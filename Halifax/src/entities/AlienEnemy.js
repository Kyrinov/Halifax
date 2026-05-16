// src/entities/AlienEnemy.js
import BaseEnemy from './BaseEnemy.js';

export const ALIEN_CONFIG = {
  textureKey:    'topdown',
  frameKey:      'manOld_stand.png',  // placeholder — no alien frame in topdown atlas
  speed:         170,                 // px/s — fast (ENMY-04)
  hp:            100,                 // ENMY-04
  radius:        14,
  alertRadius:   300,                 // chase range
  attackRadius:  80,                  // ENMY-04: AoE burst within 80px
  attackInterval: 1500,              // ms between bursts [ASSUMED]
  attackDamage:   15,                // [ASSUMED: matches robot bullet damage]
};

export default class AlienEnemy extends BaseEnemy {
  constructor(scene, x, y) {
    super(scene, x, y, ALIEN_CONFIG);
    // Green tint visually distinguishes Alien from Zombie/Robot until a real alien sprite is added
    this.sprite.setTint(0x00ff88);
  }

  // ATTACK: omnidirectional AoE burst — deals damage if player within attackRadius
  // Hit flash and float number are called at WorldScene call site per Phase 5 contract
  _attack(player, delta) {
    const now = this.scene.time.now;
    if (now - this.lastAttackTime < this.config.attackInterval) return;
    this.lastAttackTime = now;

    const dist = Phaser.Math.Distance.Between(
      this.sprite.x, this.sprite.y,
      player.sprite.x, player.sprite.y
    );
    if (dist <= this.config.attackRadius) {
      player.takeDamage(this.config.attackDamage);
      // WorldScene is responsible for hitFlash on player after this call
    }
  }
}
