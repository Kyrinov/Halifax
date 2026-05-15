// src/scenes/UIScene.js -- Phase 7 stub
// This scene runs in parallel with WorldScene (fixed camera, no setScrollFactor).
// Phase 7 adds: health bar, kill counter, level display, You Died overlay.
// State flows from WorldScene via: this.registry.set('hp', value)
// UIScene reads with:           this.registry.get('hp')
// Or live updates:              this.registry.events.on('changedata-hp', handler)
export default class UIScene extends Phaser.Scene {
  constructor() {
    super({ key: 'UI' });
  }

  create() {
    // Phase 7 stub -- intentionally empty
    // Do not add UI elements here yet (Phase 7 owns this scene)
  }
}
