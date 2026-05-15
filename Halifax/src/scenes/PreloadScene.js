// src/scenes/PreloadScene.js
// Shows a progress bar while loading all game assets.
// INFRA-02: ALL asset paths must use src/assets/ -- never local filesystem paths
// INFRA-03: Any future animation definition here must use guard: if (!this.anims.exists(key))
export default class PreloadScene extends Phaser.Scene {
  constructor() {
    super({ key: 'Preload' });
  }

  preload() {
    const cx = this.scale.width / 2;
    const cy = this.scale.height / 2;

    // Progress bar chrome
    this.add.rectangle(cx, cy, 402, 22, 0x000000);
    this.add.rectangle(cx, cy, 400, 20, 0x222222);

    // Fill bar -- origin at left-center so width expansion fills rightward
    const fill = this.add.rectangle(cx - 200, cy, 0, 20, 0x00cc66).setOrigin(0, 0.5);

    // Label
    this.add.text(cx, cy + 24, 'Loading...', {
      font: '14px monospace', fill: '#aaaaaa'
    }).setOrigin(0.5, 0);

    // Drive bar width from loader progress (0.0 -- 1.0)
    this.load.on('progress', (value) => {
      fill.width = 400 * value;
    });
    this.load.on('complete', () => {
      fill.width = 400;
    });

    // -- Asset loads ---------------
    // Character atlas: player + all non-robot enemies (zombie, alien variants)
    // CRITICAL: Pass explicit PNG path -- XML imagePath="sprites.png" does NOT
    // match actual filename. Phaser ignores imagePath when PNG is explicit.
    this.load.atlas(
      'topdown',
      'src/assets/topdown/spritesheet_characters.png',
      'src/assets/topdown/spritesheet_characters.xml'
    );

    // Alien UFO laser atlas
    // CRITICAL: Same imagePath mismatch -- XML imagePath="sheet.png". Pass explicit PNG.
    this.load.atlas(
      'lasers',
      'src/assets/alien/spritesheet_lasers.png',
      'src/assets/alien/spritesheet_lasers.xml'
    );

    // Standalone laser sprite for player projectile (Phase 5 RANG-02)
    this.load.image('laserBlue1', 'src/assets/alien/laserBlue1.png');

    // Robot images -- individual PNGs, no atlas exists for these
    this.load.image('robot_blue',  'src/assets/robots/robot_blue.png');
    this.load.image('robot_green', 'src/assets/robots/robot_green.png');

    // Audio
    this.load.audio('laser_fire', 'src/assets/audio/laser_fire.ogg');
    this.load.audio('melee_hit',  'src/assets/audio/melee_hit.ogg');
  }

  create() {
    this.scene.start('World');
  }
}
