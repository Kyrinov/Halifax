// src/entities/Player.js
// Plain ES6 class — does NOT extend Phaser.GameObjects.Sprite.
// Wraps scene.physics.add.sprite; keeps all player-owned logic here.
// WorldScene creates, wires, and calls update() each frame.
import { PLAYER_SPEED } from '../constants.js';

export default class Player {
  constructor(scene, x, y) {
    this.scene  = scene;
    this.hp     = 100;

    // physics.add.sprite requires Arcade Physics (already configured in main.js)
    // Atlas key 'topdown' loaded in PreloadScene.atlasXML; frame key is exact XML SubTexture name
    this.sprite = scene.physics.add.sprite(x, y, 'topdown', 'manBlue_stand.png');
    this.sprite.setCollideWorldBounds(true);
    // Top-down: no drag; velocity is set to 0 explicitly when no key held (instant stop)
  }

  /**
   * Call from WorldScene.update() every frame.
   * Caller must call pointer.updateWorldPoint(camera) BEFORE calling this method.
   * @param {object} wasd  - { up, down, left, right } Phaser Key objects
   * @param {Phaser.Input.Pointer} pointer - activePointer with updated worldX/worldY
   */
  update(wasd, pointer) {
    // --- Movement ---
    const dx = (wasd.right.isDown ? 1 : 0) - (wasd.left.isDown ? 1 : 0);
    const dy = (wasd.down.isDown  ? 1 : 0) - (wasd.up.isDown   ? 1 : 0);
    const diagonal = dx !== 0 && dy !== 0;
    const factor   = diagonal ? (1 / Math.sqrt(2)) : 1;
    this.sprite.setVelocity(dx * PLAYER_SPEED * factor, dy * PLAYER_SPEED * factor);
    // When no key is held, dx=0 dy=0 -> setVelocity(0,0) -> instant stop

    // --- Mouse-aim rotation ---
    // Phaser rotation=0 means "facing right".
    // manBlue_stand.png art faces UPWARD (north); subtract PI/2 so sprite points toward mouse.
    // If sprite faces right in browser, remove the - Math.PI / 2 offset.
    const angle = Phaser.Math.Angle.Between(
      this.sprite.x, this.sprite.y,
      pointer.worldX, pointer.worldY
    );
    this.sprite.rotation = angle - Math.PI / 2;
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
