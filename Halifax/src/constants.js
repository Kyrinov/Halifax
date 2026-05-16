// src/constants.js -- single source of truth for world geometry
// All scenes import from here. NEVER inline 7566 or 5730 in scene files.
export const WORLD_W = 7566;   // px (2522m x 3px/m)
export const WORLD_H = 5730;   // px (1910m x 3px/m)
export const SCALE   = 3;      // px per metre

export const BOUNDS = {
  minLat:  44.6280200,
  maxLat:  44.6451800,
  minLon: -63.5995100,
  maxLon: -63.5676700,
};

export const PLAYER_SPEED = 200;  // px/s top-down movement speed

// Combat — Melee
export const MELEE_RANGE       = 70;   // px — MLEE-02
export const MELEE_ARC_DEG     = 45;   // degrees (half-arc) — MLEE-02
export const MELEE_COOLDOWN_MS = 500;  // ms — MLEE-03
export const MELEE_DAMAGE      = 25;   // HP — MLEE-04

// Combat — Ranged
export const BULLET_SPEED      = 600;  // px/s
export const BULLET_RANGE      = 600;  // px — RANG-03
export const BULLET_DAMAGE     = 15;   // HP — RANG-03

// Combat — Feedback
export const HIT_FLASH_MS      = 120;  // ms — FDBK-01

// Combat — Enemy
export const ENEMY_BULLET_SPEED    = 400;  // px/s robot bullet speed (slower than player 600)
export const ENEMY_BULLET_RANGE    = 500;  // px robot bullet max range
export const ENEMY_BULLET_DAMAGE   = 15;   // HP dealt to player on robot bullet hit — ENMY-03
export const SPAWN_MIN_DIST        = 400;  // px minimum spawn distance from player — ENMY-01
export const ENEMY_ACTIVE_RANGE    = 1200; // px enemies beyond this are frozen — ENMY-07
export const ZOMBIE_CONTACT_DPS    = 10;   // damage per second on zombie contact — ENMY-02

// Districts — Phase 7 (DIST-01, DIST-02, DIST-03, ENMY-08)
// Geometry: 2×2 quadrant split at x=4500, y=3000
// Verified: spawn (3800, 2700) falls in Downtown quadrant
// Unlock state is NOT stored here — WorldScene owns _unlockedDistricts Set to avoid
// ES module mutation persisting across scene restarts (RESEARCH pitfall 2).
export const DISTRICTS = [
  {
    id: 'downtown',
    name: 'Downtown',
    x1: 0,    y1: 0,    x2: 4500, y2: 3000,
    killThreshold: 0,
    enemies: [{ type: 'zombie', count: 5 }],
  },
  {
    id: 'northEnd',
    name: 'North End',
    x1: 4500, y1: 0,    x2: 7566, y2: 3000,
    killThreshold: 10,
    enemies: [{ type: 'zombie', count: 3 }, { type: 'robot', count: 3 }],
  },
  {
    id: 'southEnd',
    name: 'South End',
    x1: 0,    y1: 3000, x2: 4500, y2: 5730,
    killThreshold: 25,
    enemies: [{ type: 'robot', count: 5 }],
  },
  {
    id: 'waterfront',
    name: 'Waterfront',
    x1: 4500, y1: 3000, x2: 7566, y2: 5730,
    killThreshold: 45,
    enemies: [{ type: 'robot', count: 3 }, { type: 'alien', count: 3 }],
  },
];

export const DOWNTOWN_SPAWN = { x: 3800, y: 2700 };
