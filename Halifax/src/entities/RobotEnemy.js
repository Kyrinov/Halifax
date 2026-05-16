// src/entities/RobotEnemy.js
import BaseEnemy from './BaseEnemy.js';

export const ROBOT_CONFIG = {
  textureKey:     'topdown',
  frameKey:       'robot1_stand.png',  // confirmed in spritesheet_characters.xml
  speed:          130,                 // px/s — medium (ENMY-03)
  hp:             80,                  // ENMY-03
  radius:         14,
  alertRadius:    500,                 // ENMY-03: chase before entering 350px firing range
  attackRadius:   350,
  attackInterval: 1500,               // ms between shots [ASSUMED]
};

export default class RobotEnemy extends BaseEnemy {
  constructor(scene, x, y) {
    super(scene, x, y, ROBOT_CONFIG);
  }

  // ATTACK: fire a laserGreen1 projectile at the player on cooldown
  // Uses scene.time.now (Phaser clock — respects scene pause, NOT Date.now())
  _attack(player, delta) {
    const now = this.scene.time.now;
    if (now - this.lastAttackTime < this.config.attackInterval) return;
    this.lastAttackTime = now;

    const angle = Phaser.Math.Angle.Between(
      this.sprite.x, this.sprite.y,
      player.sprite.x, player.sprite.y
    );
    // enemyBulletPool is set on WorldScene in Wave 2 wiring
    if (this.scene.enemyBulletPool) {
      this.scene.enemyBulletPool.fireAt(this.sprite.x, this.sprite.y, angle);
    }
    this.sprite.rotation = angle;
  }
}
