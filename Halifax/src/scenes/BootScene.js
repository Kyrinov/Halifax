// src/scenes/BootScene.js
// Boot scene -- minimal entry point. Starts the Preload scene immediately.
// NOTE: All animation definitions MUST be wrapped with anims.exists(key) guard
// Phaser's animation manager survives scene restarts -- without the guard,
// scene restart throws "Animation with key X already exists".
export default class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Boot' });
  }

  create() {
    this.scene.start('Preload');
  }
}
