// src/entities/ZombieEnemy.js
import BaseEnemy from './BaseEnemy.js';

export const ZOMBIE_CONFIG = {
  textureKey:     'topdown',
  frameKey:       'zoimbie1_stand.png', // CRITICAL TYPO — z-o-i-m-b-i-e from spritesheet_characters.xml
  speed:          80,                   // px/s — slow (ENMY-02)
  hp:             60,                   // ENMY-02
  radius:         14,
  alertRadius:    300,                  // ENMY-02: chase when within 300px
  attackRadius:   30,                   // contact threshold px
  attackInterval: 0,                    // contact damage is per-frame accumulator, not cooldown-gated
};

export default class ZombieEnemy extends BaseEnemy {
  constructor(scene, x, y) {
    super(scene, x, y, ZOMBIE_CONFIG);
    this._patrolTimer = 0;
    this._patrolVx    = 0;
    this._patrolVy    = 0;
  }

  // Random-wander: pick a new random direction every 1500-2500ms
  _patrol(delta) {
    this._patrolTimer -= delta;
    if (this._patrolTimer <= 0) {
      const angle      = Math.random() * Math.PI * 2;
      const wander     = this.config.speed * 0.5; // half speed while patrolling
      this._patrolVx   = Math.cos(angle) * wander;
      this._patrolVy   = Math.sin(angle) * wander;
      this._patrolTimer = 1500 + Math.random() * 1000;
      this.sprite.rotation = angle;
    }
    this.sprite.setVelocity(this._patrolVx, this._patrolVy);
  }

  // ATTACK: stop and wait for contact — damage is handled in WorldScene accumulator (10 dmg/s)
  _attack(player, delta) {
    this.sprite.setVelocity(0, 0);
  }
}
