// src/combat/Projectile.js
// Plain ES6 class — does NOT extend Phaser.Scene or any Phaser class.
// Manages a physics.add.group pool of ArcadeSprite bullets (laserBlue1.png).
// WorldScene calls fireAt() on pointerdown and update(delta, collisionIndex) each frame.
// Building collision is handled via circleIntersectsBuildings(collisionIndex, ...) — NOT via
// physics.add.overlap(bulletGroup, buildingGroup) which would require 3,575 Zone bodies.
import { BULLET_SPEED, BULLET_RANGE } from '../constants.js';
import { circleIntersectsBuildings } from '../map/geometry.js';

export default class Projectile {
  /**
   * @param {Phaser.Scene} scene - WorldScene; owns the Arcade Physics world
   */
  constructor(scene) {
    this.scene = scene;

    // Pool: getFirstDead() retrieves inactive bullet or creates up to maxSize.
    // defaultKey ensures getFirstDead(true, ...) creates with correct texture.
    // allowGravity false: top-down game — no gravity applied.
    this.bulletGroup = scene.physics.add.group({
      classType: Phaser.Physics.Arcade.Sprite,
      maxSize: 20,        // RANG-05: unlimited ammo; 20 simultaneous bullets is the only cap
      allowGravity: false,
      defaultKey: 'laserBlue1',
    });
  }

  /**
   * Fire a bullet from (x, y) in the direction of angle (radians).
   * Retrieves from pool — silently drops if pool is exhausted (20 simultaneous bullets).
   * Plays laser_fire sound immediately (FDBK-04: <50ms via WebAudio).
   * @param {number} x     - world X to spawn bullet (player sprite x)
   * @param {number} y     - world Y to spawn bullet (player sprite y)
   * @param {number} angle - direction in radians (Phaser.Math.Angle.Between result)
   */
  fireAt(x, y, angle) {
    // Pass texture key explicitly — avoids missing-texture if defaultKey config ignored
    const bullet = this.bulletGroup.getFirstDead(true, x, y, 'laserBlue1');
    if (!bullet) return; // pool exhausted — silently drop; not an error

    bullet.setActive(true).setVisible(true);

    // laserBlue1.png is 38x100px oriented vertically (facing up/north).
    // If bullet visually flies sideways in browser, change to: angle + Math.PI / 2
    // (Assumption A1 from RESEARCH.md — verify in first smoke-test)
    bullet.setRotation(angle);

    bullet.setVelocity(
      Math.cos(angle) * BULLET_SPEED,
      Math.sin(angle) * BULLET_SPEED
    );
    bullet.distanceTravelled = 0;

    // FDBK-04: play on same frame as user gesture — WebAudio fires synchronously
    this.scene.sound.play('laser_fire');
  }

  /**
   * Call from WorldScene.update(time, delta) every frame.
   * Checks building collision via spatial grid (RANG-04) then range kill.
   * @param {number} delta           - frame delta in ms (Phaser passes this to update)
   * @param {object} [collisionIndex] - spatial grid from createBuildingCollisionIndex(); optional
   *                                    (undefined before worker resolves — building check is skipped)
   */
  update(delta, collisionIndex) {
    this.bulletGroup.children.each((bullet) => {
      if (!bullet.active) return; // FIRST check — bullet.body may be disabled; don't access

      // RANG-04: building hit check — uses the geometry spatial grid, radius 4px matches bullet sprite
      if (collisionIndex && circleIntersectsBuildings(collisionIndex, bullet.x, bullet.y, 4)) {
        this.bulletGroup.killAndHide(bullet);
        bullet.body.stop(); // zero velocity so bullet doesn't drift if briefly re-enabled
        return;
      }

      bullet.distanceTravelled += BULLET_SPEED * (delta / 1000);
      if (bullet.distanceTravelled >= BULLET_RANGE) {
        this.bulletGroup.killAndHide(bullet);
        bullet.body.stop();
      }
    });
  }
}
