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
