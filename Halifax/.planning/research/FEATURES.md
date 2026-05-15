# Halifax — Feature Research: Top-Down Open-World Design Patterns

*Research date: 2026-05-15. Scope: GTA 1/2-style browser game, v1 walking + combat only.*

---

## How to Read This Document

Each section answers one research question. Features are tagged:

- **[TABLE STAKES]** — absent = the game feels broken or unfinished. Ship these.
- **[DIFFERENTIATOR]** — absent = fine, present = noticeably better. Prioritize after table stakes.
- **[ANTI-FEATURE]** — tempting but costs more than it adds for v1 scope. Avoid.

Complexity ratings: `low` (< 1 day), `medium` (1–3 days), `high` (3+ days) for a single Qwen coding session.

---

## 1. Table-Stakes Features for Top-Down Open-World Feel

### Movement Feel

**[TABLE STAKES]** Analog-style acceleration/deceleration — complexity: `low`

The player sprite must not teleport between tiles. Apply a velocity model: pressing WASD increases velocity toward a max speed cap; releasing keys applies friction deceleration over ~4–6 frames. Without this, movement feels like a grid puzzle, not an open world. Implementation: maintain `player.vx` / `player.vy`, multiply by `0.85` per frame when no key held.

**[TABLE STAKES]** 8-directional movement with diagonal normalization — complexity: `low`

If both W+D are held simultaneously, normalize the velocity vector so diagonal speed equals cardinal speed (multiply by `1/sqrt(2) ≈ 0.707`). Failing to do this makes diagonal movement 40% faster and ruins any distance-based game mechanic.

**[TABLE STAKES]** Sprite facing direction matches movement direction — complexity: `low`

Player sprite must rotate or flip to face the direction of travel. For a top-down shooter this means storing `player.angle` and using `canvas.rotate()` or a directional spritesheet (N/S/E/W + diagonals = 8 frames). Stationary facing direction should persist — do not snap to "down" when idle.

**[DIFFERENTIATOR]** Running/walking speed toggle (Shift to sprint) — complexity: `low`

GTA 1 had a walk/run toggle. For Halifax: hold Shift to sprint at 1.6× speed. Adds tactical feel when fleeing vs approaching enemies. Simple multiplier on max velocity.

**[ANTI-FEATURE]** Tile-locked grid movement — complexity: n/a

Avoid snapping the player to a tile grid per keypress. This pattern belongs in puzzle games and RPGs, not action games. OSM geometry is polyline-based, not grid-based anyway.

### Camera Behavior

**[TABLE STAKES]** Smooth camera follow with lerp — complexity: `low`

Camera world-position moves toward player position by `lerp(camera, player, 0.1)` per frame. Do not hard-lock camera to player pixel — that creates jitter when physics runs. In Phaser 3: `camera.startFollow(player, true, 0.1, 0.1)` (the lerp arguments).

**[TABLE STAKES]** Camera world bounds clamped to map extents — complexity: `low`

Camera must not scroll past the OSM map boundary. In Phaser 3: `camera.setBounds(0, 0, mapWidth, mapHeight)`. Without this, the player can walk off into black void.

**[DIFFERENTIATOR]** Camera look-ahead in movement direction — complexity: `medium`

Offset camera target 80–120px ahead of player in movement direction. Gives the player more screen space to react to what is ahead. Implementation: bias the lerp target by `velocity.normalized * lookaheadDistance`.

**[DIFFERENTIATOR]** Subtle camera shake on heavy hits — complexity: `low`

Add a screen shake pool: `shake(intensity, durationMs)` translates camera by a decaying sine wave. ~5px intensity, 200ms duration on player taking damage. Covered under combat feedback in section 5.

**[ANTI-FEATURE]** Zoom on combat or special events — complexity: `medium`

Dynamic zoom disrupts spatial awareness in an open world. Players need consistent map scale to understand enemy positions and escape routes. Hard lock zoom to a single value for v1.

---

## 2. Melee vs Ranged Combat — Input, Range Checking, Visual Feedback

### Input Scheme

**[TABLE STAKES]** Melee on keypress (F or Space), ranged on mouse aim + click — complexity: `low`

The canonical browser top-down shooter split:
- Melee: single key (`F` or `Space`). Instant, no aiming required. Triggers an arc-shaped hitzone in front of the player.
- Ranged: mouse cursor defines aim direction. Left click fires. This is the scheme used in Hotline Miami, Nuclear Throne, and Enter the Gungeon — the muscle memory is established.

Do not put both attacks on the same button. Do not require the player to stop moving to attack.

**[TABLE STAKES]** Melee cooldown (no button-hold spam) — complexity: `low`

After melee activation, lock the action for 400–600ms. Store `lastMeleeTime` and compare against `Date.now()`. Without a cooldown, melee becomes a rapid-fire auto-attack that makes ranged weapons irrelevant.

**[DIFFERENTIATOR]** Weapon pickup changes ranged weapon type — complexity: `medium`

When the player picks up a dropped weapon, the active ranged slot changes (pistol → shotgun → rifle). Show the current weapon name in HUD bottom-left. Adds reason to approach downed enemies.

**[ANTI-FEATURE]** Click-to-move (RTS-style) mixed with WASD — complexity: `medium`

Mixing WASD locomotion with click-to-move for attack direction creates input conflict when the player tries to strafe while shooting. Choose one locomotion scheme. WASD is correct here.

### Range Check Approach

**[TABLE STAKES]** Circle/radius check for melee — complexity: `low`

Melee hit detection: `distance(player, enemy) < meleeRange`. Use 60–80px range for a standard melee attack, 120–150px for a lunge attack. No raycasting needed. Apply in the attack arc: only enemies within ±45° of player facing direction are hit (dot product check against facing vector).

**[TABLE STAKES]** Projectile-based range for ranged attacks — complexity: `low`

Fire a projectile entity that moves at fixed velocity each frame. Collision detection: check projectile circle against enemy circle each frame. Destroy projectile on first hit or when it exceeds max range (800–1200px). Do not use hitscan for v1 — projectiles are visible and trainable.

**[DIFFERENTIATOR]** Melee hit arc visualization (brief flash) — complexity: `low`

Draw a transparent wedge/arc on the canvas for one frame when melee connects. 80° arc, 80px radius, white or yellow fill at 30% alpha. Makes the player feel the attack landed even without audio.

### Visual Feedback

See section 5 (minimum feedback loop) for the full treatment. Short version: flash the hit enemy red, play a thud/impact sound, apply knockback.

---

## 3. Enemy AI Patterns for Browser Top-Down Games

### The Correct Pattern: Simple FSM with Three States

**[TABLE STAKES]** Three-state FSM per enemy type: PATROL → CHASE → ATTACK — complexity: `medium`

Every enemy has three states. Transitions driven by distance thresholds:

```
PATROL:
  if distance(enemy, player) < alertRadius → CHASE

CHASE:
  move toward player at enemy.speed
  if distance(enemy, player) < attackRadius → ATTACK
  if distance(enemy, player) > loseRadius → PATROL

ATTACK:
  execute attack (melee contact damage or fire projectile)
  if distance(enemy, player) > attackRadius → CHASE
```

This three-state loop covers 90% of top-down action game AI. Do not add more states for v1.

**[TABLE STAKES]** Per-enemy-type parameter differentiation — complexity: `low`

The FSM code is shared. What differs between Zombie, Robot, and Alien is the parameter table:

| Enemy   | alertRadius | speed    | attackRadius | attackType     | attackInterval |
|---------|-------------|----------|--------------|----------------|----------------|
| Zombie  | 150px       | 60 px/s  | 30px (touch) | melee (contact)| 1000ms         |
| Robot   | 300px       | 110 px/s | 250px        | ranged (bullet)| 1500ms         |
| Alien   | 400px       | 160 px/s | 80px         | charge + burst | 800ms          |

**[TABLE STAKES]** Separation steering (enemies don't stack) — complexity: `low`

When two enemies overlap, apply a small repulsion force away from each other each frame. Without this, 10 zombies collapse into a single pixel and the player takes 10× damage from what looks like one hit. Implementation: for each enemy pair within 40px, push apart by `(overlap * 0.3)`.

**[DIFFERENTIATOR]** Pathfinding around static obstacles (buildings) — complexity: `high`

True A* around OSM building polygons is expensive to implement and expensive to compute with 20+ enemies. For v1: skip this. Enemies that get briefly stuck on a corner will wander free within 2–3 frames due to separation steering. Reserve pathfinding for a dedicated optimization phase.

**[DIFFERENTIATOR]** Enemy hearing radius (alert on gunshot) — complexity: `low`

When the player fires, trigger CHASE state on any enemy within 400px, even if they cannot "see" the player. Adds stealth-breaking tension. Store a global `lastShotPosition` and check nearby enemies.

**[ANTI-FEATURE]** Per-enemy group coordination / flanking logic — complexity: `high`

Do not implement group AI for v1. Emergent flanking behavior already appears naturally from separation steering + different speed values. Explicit flanking requires shared state between enemies and adds significant debugging surface area.

**[ANTI-FEATURE]** Line-of-sight raycasting for PATROL → CHASE — complexity: `medium`

Using a distance radius threshold for alert is correct. LOS raycasting against OSM building polygons requires polygon intersection math and is brittle near polygon edges. The game will feel fine without it — zombies that sense the player through walls are a genre convention, not a bug.

---

## 4. Transitioning Between Safe Zone and Combat Zone (Without Missions)

### Core Pattern: Proximity-Based Spawn Triggers

**[TABLE STAKES]** District zones defined as world-space rectangles or polygons — complexity: `low`

Each Halifax district (Downtown, North End, South End, Dartmouth) is defined as a bounding rectangle in world coordinates derived from the OSM bounds. The player's world position is checked against these rectangles each frame. Transition triggers fire when the player enters or exits a zone.

**[TABLE STAKES]** Spawn budget per district (max enemies alive at once) — complexity: `low`

Each district has a `maxEnemies` cap (e.g., Downtown = 8, North End = 12). A district spawn loop runs every 3–5 seconds: if `aliveEnemies < maxEnemies` and player is within district, spawn one enemy at a random edge point of the district that is at least 400px from the player. This avoids spawn-camping and keeps performance bounded.

**[TABLE STAKES]** "Area clear" condition gates next district — complexity: `medium`

A district is considered cleared when the player has accumulated `killsRequired` kills within it (tracked per district). On clear: unlock the next district, show a brief HUD notification ("North End: Cleared"), begin spawning the next district's enemy type. Do not require every live enemy to be dead — that creates degenerate "find the last zombie" hunts.

**[DIFFERENTIATOR]** Visible district boundary indication on the map — complexity: `low`

Draw a faint colored overlay on the district tile area. Color shifts from neutral (unlocked, safe) to red-tinted (active combat zone) when enemies are spawning. Players need a spatial signal that they are moving into danger without a mission marker.

**[DIFFERENTIATOR]** Escalating enemy density as kills increase — complexity: `low`

Instead of a single `maxEnemies`, use `maxEnemies = baseCount + floor(playerKills / 10)` capped at a maximum. District feels progressively more dangerous as the session continues. Reset on district clear.

**[DIFFERENTIATOR]** Passive safe zone radius around district entry point — complexity: `low`

Define a 200px safe radius around each district unlock boundary crossing. Enemies do not spawn inside this radius. Gives players a "breath" moment on entering a new district before combat begins.

**[ANTI-FEATURE]** Respawn waves with countdown timer (tower defense style) — complexity: `medium`

Timed wave UI (enemy wave in 10... 9... 8...) breaks open-world feel. The player should be able to wander and stumble into danger, not wait for a scripted wave. Use continuous proximity spawning instead.

**[ANTI-FEATURE]** Faction/territory system with map ownership — complexity: `high`

Having districts flip between player-controlled and enemy-controlled with reconquest mechanics is a GTA 2 / Saints Row mechanic. Out of scope for v1 — adds persistent state complexity with no validated user demand.

---

## 5. Minimum Feedback Loop for Top-Down Combat to Feel Good

This is the single most important section. Combat feel is the product of layered feedback signals firing within 100ms of an event. Remove any one layer and the game feels cheaper.

### Hit Registration Feedback (on player attack landing)

**[TABLE STAKES]** Enemy hit flash — complexity: `low`

When a projectile or melee strike damages an enemy: tint the enemy sprite white or red for 100–150ms then restore. Implementation in Phaser 3: `enemy.setTint(0xff0000); this.time.delayedCall(120, () => enemy.clearTint())`. This is the single highest-ROI piece of feedback in the game. Do not skip it.

**[TABLE STAKES]** Damage number popup — complexity: `low`

Spawn a floating text object at the enemy's world position showing the damage value (e.g., "12"). Animate it floating upward over 500ms then destroy. Provides immediate quantitative confirmation. In Phaser 3: `this.add.text(x, y, dmg).setDepth(100)` with a tween.

**[TABLE STAKES]** Impact sound on hit — complexity: `low`

Play a short (< 200ms) impact sound on hit. Use different sounds for melee hit vs bullet hit vs enemy death. The Kenney Audio packs include `Impact_Sounds/` and `Retro Sounds/` with appropriate assets. No audio = combat feels silent and unconvincing even with all visual feedback present.

**[DIFFERENTIATOR]** Knockback on hit — complexity: `low`

When an enemy is hit, apply a brief velocity impulse away from the attack direction: `enemy.vx += atkDir.x * 80; enemy.vy += atkDir.y * 80`. Decays over 150ms. Makes hits feel physically weighty. Also provides a brief tactical gap — the enemy needs to close distance again.

**[DIFFERENTIATOR]** Hit pause (hitstop) — complexity: `low`

Freeze the game loop for 1–3 frames (16–50ms) on a successful heavy hit. Classic fighting game technique. Implementation: set a `hitstopFrames` counter; while `> 0`, skip physics update but render normally. Creates a perception of impact weight with minimal code.

### Taking Damage Feedback (on player hit)

**[TABLE STAKES]** Player red flash on damage taken — complexity: `low`

Mirror the enemy hit flash on the player sprite. Red tint for 200ms. Players must know they were hit.

**[TABLE STAKES]** Screen red vignette overlay on low health — complexity: `low`

When player HP < 30%, draw a semi-transparent red rectangle over the screen edges (vignette). Reinforces urgency without covering gameplay. Fade in gradually as HP drops.

**[TABLE STAKES]** Health bar decrements visibly — complexity: `low`

HUD health bar must animate: when HP drops, show a "ghost" bar that fades from the old value to the new value over 300ms. Instant snap to new value looks like a bug.

**[DIFFERENTIATOR]** Screen shake on heavy player damage — complexity: `low`

For hits that take > 20% of max HP, trigger `shake(6, 250)`. Mild shake — not enough to cause nausea, enough to register as a significant event. See camera shake note in section 1.

**[DIFFERENTIATOR]** Directional damage indicator — complexity: `low`

Draw a brief red arc at the edge of the screen in the direction the damage came from. GTA V and Halo popularized this. Helps the player locate the attacker.

**[ANTI-FEATURE]** Death cutscene or non-interactive death animation — complexity: `medium`

When the player dies, show a "You Died" overlay and a respawn button. Do not play a fall-down animation that locks input for 2 seconds. Players who are already frustrated by dying do not want to wait.

### Attack Execution Feedback (on player pressing attack)

**[TABLE STAKES]** Muzzle flash sprite on ranged fire — complexity: `low`

Spawn a 1-frame particle or small sprite at the gun barrel position on fire. Renders for one frame then destroys. Provides instant visual confirmation the shot was fired. The Kenney Topdown Shooter pack includes muzzle flash sprites.

**[TABLE STAKES]** Gunshot audio on ranged fire — complexity: `low`

Play a gunshot sound on click. The latency from click to audio must be < 50ms or it feels laggy. Use the Web Audio API directly (not `<audio>` element) to avoid buffering delay. Phaser 3 uses Web Audio by default.

**[DIFFERENTIATOR]** Shell casing eject particle — complexity: `low`

Eject a small sprite at 90° offset from aim direction, give it a short arc and fade. Pure cosmetic, adds tactile richness. 5 lines of code with Phaser particle emitter.

**[DIFFERENTIATOR]** Melee swing animation (1–2 frame) — complexity: `low`

Brief directional sprite swap or arm-swing animation on melee press. Even a 2-frame animation (neutral → extended) makes the melee feel intentional. Without it, melee hit detection fires invisibly.

---

## 6. GTA 1-Style District / Wanted-Level Progression Data Model

### District Data Model

**[TABLE STAKES]** District as a first-class data object — complexity: `low`

```javascript
const DISTRICTS = [
  {
    id: "downtown",
    name: "Downtown Halifax",
    bounds: { x: 0, y: 0, w: 2400, h: 1800 },       // world-space pixels
    osmBounds: { minLat: 44.636, maxLat: 44.645,
                 minLon: -63.585, maxLon: -63.568 },
    unlocked: true,                                   // first district starts open
    cleared: false,
    killsRequired: 25,
    killsAccumulated: 0,
    enemyTypes: ["zombie"],
    spawnConfig: {
      maxAlive: 8,
      spawnIntervalMs: 3000,
      spawnEdgeBuffer: 400,                           // min distance from player
    },
    nextDistrict: "northEnd"
  },
  {
    id: "northEnd",
    name: "North End",
    bounds: { x: 0, y: -1800, w: 2400, h: 1800 },
    unlocked: false,
    cleared: false,
    killsRequired: 40,
    killsAccumulated: 0,
    enemyTypes: ["zombie", "robot"],
    spawnConfig: { maxAlive: 12, spawnIntervalMs: 2500, spawnEdgeBuffer: 400 },
    nextDistrict: "southEnd"
  },
  {
    id: "southEnd",
    name: "South End",
    unlocked: false,
    cleared: false,
    killsRequired: 60,
    killsAccumulated: 0,
    enemyTypes: ["robot"],
    spawnConfig: { maxAlive: 15, spawnIntervalMs: 2000, spawnEdgeBuffer: 400 },
    nextDistrict: "dartmouth"
  },
  {
    id: "dartmouth",
    name: "Dartmouth",
    unlocked: false,
    cleared: false,
    killsRequired: 80,
    killsAccumulated: 0,
    enemyTypes: ["robot", "alien"],
    spawnConfig: { maxAlive: 20, spawnIntervalMs: 1500, spawnEdgeBuffer: 400 },
    nextDistrict: null
  }
];
```

**[TABLE STAKES]** Kill attribution to district — complexity: `low`

When an enemy dies, determine which district it was in (point-in-bounds check). Increment `district.killsAccumulated`. On threshold met: set `district.cleared = true`, set `DISTRICTS[nextDistrictId].unlocked = true`, emit a `"districtCleared"` event.

**[TABLE STAKES]** Player level derived from total kills (not XP) — complexity: `low`

```javascript
player.level = Math.floor(player.totalKills / 15) + 1;
```

Level is a display value and a gate. It does not modify player stats in v1 — it signals progression. Show "Level 3" in HUD. District unlock checks reference `player.level >= district.requiredLevel` as a secondary guard so players cannot sequence-break by sprinting to Dartmouth.

**[DIFFERENTIATOR]** Wanted-level heat system (GTA-style) — complexity: `medium`

Optional for v1. If implemented: track `heatLevel` 0–5 per district. Killing enemies raises heat. Heat decays over 30 seconds with no kills. High heat spawns tougher/faster enemies. This is the GTA 1 "wanted" mechanic transposed to a zombie/robot context. Data model addition:

```javascript
district.heat = 0;           // 0–5
district.heatDecayTimer = 0; // ms since last kill
// On kill: district.heat = Math.min(5, district.heat + 0.5)
// Per frame: if timeSinceKill > 30000, district.heat = Math.max(0, district.heat - 0.01)
// spawnConfig.maxAlive += Math.floor(district.heat)
```

**[ANTI-FEATURE]** Persistent save between browser sessions for v1 — complexity: `medium`

LocalStorage persistence of district cleared state adds save/load logic, version migration, and edge cases (corrupted state, player loads mid-district). For v1: game state resets on page refresh. Add persistence only after the core loop is validated.

**[ANTI-FEATURE]** Per-district leaderboard or score ranking — complexity: `high`

Requires a backend or third-party service. Out of scope. A local high-score display (kills this session) is fine but not a district leaderboard.

---

## Summary: Build Order for Qwen

Priority order for a single agent coding session targeting v1 completeness:

1. **Movement + camera** (velocity model, 8-dir normalization, lerp follow, bounds clamp)
2. **Enemy FSM** (three states, parameter table for three types, separation steering)
3. **Combat input** (melee keypress + arc check, ranged mouse-aim + projectile)
4. **Hit feedback** (enemy red flash, damage popup, hit sound, player red flash, health bar anim)
5. **District data model** (DISTRICTS array, kill attribution, unlock chain)
6. **Spawn system** (per-district spawn budget loop, edge-buffer placement)
7. **HUD** (health bar, level, current district name, active weapon name)
8. **Screen shake + muzzle flash** (polish layer, add last)

All items in steps 1–7 are table stakes. Step 8 items are differentiators that take under 30 minutes each and should be included before first playtest.

---

*Sources: GTA 1 (1997) design documentation, Nuclear Throne, Hotline Miami, Enter the Gungeon, and Phaser 3 official documentation patterns. Analysis calibrated to Halifax PROJECT.md constraints: vanilla JS / Phaser 3, single-file entry, OSM map data, Kenney asset library.*
