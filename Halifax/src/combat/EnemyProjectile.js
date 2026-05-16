// src/combat/EnemyProjectile.js
// Mirror of Projectile.js — robot enemy bullets.
// Uses 'laserGreen1' (from 'lasers' atlas) to visually distinguish from player's 'laserBlue1'.
// No sound on fire — gunshot feedback is player-only (FDBK-04).
import { ENEMY_BULLET_SPEED, ENEMY_BULLET_RANGE } from '../constants.js';
import { circleIntersectsBuildings } from '../map/geometry.js';

export default class EnemyProjectile {
  /**
   * @param {Phaser.Scene} scene - WorldScene
   */
  constructor(scene) {
    this.scene = scene;

    this.bulletGroup = scene.physics.add.group({
      classType: Phaser.Physics.Arcade.Sprite,
      maxSize:   30,            // robot bullets can have more simultaneous than player
      allowGravity: false,
      defaultKey: 'laserGreen1',
    });
  }

  _kill(bullet) {
    bullet.distanceTravelled = 0;
    bullet.body.stop();
    bullet.disableBody(true, true);
  }

  /**
   * Fire an enemy bullet from (x, y) in direction of angle.
   * 'laserGreen1.png' is in the 'lasers' atlas (confirmed from spritesheet_lasers.xml).
   */
  fireAt(x, y, angle) {
    const bullet = this.bulletGroup.getFirstDead(true, x, y, 'laserGreen1');
    if (!bullet) return; // pool exhausted — silently drop

    bullet.enableBody(true, x, y, true, true);
    bullet.setDepth(20);
    bullet.setScale(0.16);
    bullet.setSize(8, 8, true);
    // laserGreen1.png faces UP same as laserBlue1 — add PI/2 to align with travel direction
    bullet.setRotation(angle + Math.PI / 2);
    bullet.setVelocity(
      Math.cos(angle) * ENEMY_BULLET_SPEED,
      Math.sin(angle) * ENEMY_BULLET_SPEED
    );
    bullet.distanceTravelled = 0;
    // NO sound.play() — enemy bullets are silent (only player fire plays laser_fire sound)
  }

  /**
   * Call from WorldScene.update() every frame.
   */
  update(delta, collisionIndex) {
    this.bulletGroup.children.each((bullet) => {
      if (!bullet.active) return;

      if (collisionIndex && circleIntersectsBuildings(collisionIndex, bullet.x, bullet.y, 4)) {
        this._kill(bullet);
        return;
      }

      bullet.distanceTravelled += ENEMY_BULLET_SPEED * (delta / 1000);
      if (bullet.distanceTravelled >= ENEMY_BULLET_RANGE) {
        this._kill(bullet);
      }
    });
  }
}
