// src/entities/Player.js
// Plain ES6 class — does NOT extend Phaser.GameObjects.Sprite.
// Wraps scene.physics.add.sprite; keeps all player-owned logic here.
// WorldScene creates, wires, and calls update() each frame.
import { PLAYER_SPEED } from '../constants.js';
import { DEFAULT_PLAYER_RADIUS, circleIntersectsBuildings } from '../map/geometry.js';

export default class Player {
  constructor(scene, x, y) {
    this.scene  = scene;
    this.hp     = 100;
    this.radius = DEFAULT_PLAYER_RADIUS;

    // physics.add.sprite requires Arcade Physics (already configured in main.js)
    // Atlas key 'topdown' loaded in PreloadScene.atlasXML; frame key is exact XML SubTexture name
    this.sprite = scene.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png');
    this.sprite.setCollideWorldBounds(true);
    this.sprite.body.setCircle(this.radius, 2, 8);
    // Top-down: no drag; velocity is set to 0 explicitly when no key held (instant stop)
  }

  /**
   * Call from WorldScene.update() every frame.
   * Caller must call pointer.updateWorldPoint(camera) BEFORE calling this method.
   * @param {object} wasd  - { up, down, left, right } Phaser Key objects
   * @param {Phaser.Input.Pointer} pointer - activePointer with updated worldX/worldY
   */
  update(wasd, pointer, collisionIndex, deltaMs) {
    // --- Movement ---
    const dx = (wasd.right.isDown ? 1 : 0) - (wasd.left.isDown ? 1 : 0);
    const dy = (wasd.down.isDown  ? 1 : 0) - (wasd.up.isDown   ? 1 : 0);
    const diagonal = dx !== 0 && dy !== 0;
    const factor   = diagonal ? (1 / Math.sqrt(2)) : 1;
    const step = PLAYER_SPEED * (deltaMs / 1000);
    const moveX = dx * factor * step;
    const moveY = dy * factor * step;
    this.sprite.setVelocity(0, 0);

    if (moveX !== 0 || moveY !== 0) {
      this.moveWithFootprintCollision(moveX, moveY, collisionIndex);
    }

    // --- Mouse-aim rotation ---
    // Phaser rotation=0 means "facing right"; manBlue_stand.png uses that same orientation.
    const angle = Phaser.Math.Angle.Between(
      this.sprite.x, this.sprite.y,
      pointer.worldX, pointer.worldY
    );
    this.sprite.rotation = angle;
  }

  moveWithFootprintCollision(moveX, moveY, collisionIndex) {
    let nextX = this.sprite.x + moveX;
    let nextY = this.sprite.y;
    if (!this.collidesAt(nextX, nextY, collisionIndex)) {
      this.sprite.setPosition(nextX, this.sprite.y);
    }

    nextX = this.sprite.x;
    nextY = this.sprite.y + moveY;
    if (!this.collidesAt(nextX, nextY, collisionIndex)) {
      this.sprite.setPosition(this.sprite.x, nextY);
    }
  }

  collidesAt(x, y, collisionIndex) {
    const clampedX = Phaser.Math.Clamp(x, this.radius, this.scene.physics.world.bounds.width - this.radius);
    const clampedY = Phaser.Math.Clamp(y, this.radius, this.scene.physics.world.bounds.height - this.radius);
    if (clampedX !== x || clampedY !== y) return true;
    return circleIntersectsBuildings(collisionIndex, x, y, this.radius);
  }

  /**
   * Reduce HP by amount (floor at 0) and flash the sprite red for 150ms.
   * @param {number} amount - damage amount (positive number)
   */
  takeDamage(amount) {
    this.hp -= amount;
    if (this.hp < 0) this.hp = 0;

    // setTint is WebGL-only — silently no-ops on Canvas renderer (acceptable for v1)
    this.sprite.setTint(0xff4444);
    // Use Phaser scene timer, NOT setTimeout — pauses correctly when scene pauses
    this.scene.time.delayedCall(150, () => {
      this.sprite.clearTint();
    });
  }
}
