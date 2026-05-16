// src/main.js -- Phaser.Game entry point
import BootScene    from './scenes/BootScene.js';
import PreloadScene from './scenes/PreloadScene.js';
import WorldScene   from './scenes/WorldScene.js';
import UIScene      from './scenes/UIScene.js';

const config = {
  type: Phaser.AUTO,
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: '#1a1a2e',
  physics: {
    default: 'arcade',
    arcade: { gravity: { y: 0 }, debug: false }
  },
  scene: [BootScene, PreloadScene, WorldScene, UIScene]
};

window.game = new Phaser.Game(config);
window.ws = () => window.game.scene.getScene('World');
