// src/scenes/WorldScene.js -- Phase 1 stub
// Full implementation in Phase 3 (map render) and Phase 4 (player entity).
//
// INFRA-03 REMINDER: Every animation definition in this file (and all future phases)
// MUST be wrapped with:
//   if (!this.anims.exists('key')) { ... }
// Phaser's animation manager is global and survives scene restarts. Without the guard,
// restarting this scene will throw "Animation with key X already exists".
import { WORLD_W, WORLD_H } from '../constants.js';

export default class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'World' });
    // Phase 2: OSM data storage -- populated by Worker onmessage; consumed by Phase 3 render
    this.roads = null;
    this.buildings = null;
  }

  create() {
    // Green rectangle fills the full world bounds
    // Phase 3 replaces this with the OSM RenderTexture
    this.add.rectangle(0, 0, WORLD_W, WORLD_H, 0x2d5a27).setOrigin(0, 0);

    // Clamp camera to world edges -- prevents black void at boundaries
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);

    // Center camera on world (no player to follow yet -- Phase 4 adds camera.startFollow)
    this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);

    // Phase 2: Spawn OSM Worker after Phaser finishes loading all assets.
    // Worker path is relative to index.html / server root -- NOT to this file.
    // RESEARCH.md Pitfall 1: do NOT use './map/osmWorker.js' or '../map/osmWorker.js'.
    const worker = new Worker('src/map/osmWorker.js');

    worker.onmessage = (event) => {
      if (event.data.error) {
        console.error('OSM parse failed:', event.data.error);
        return;
      }
      this.roads = event.data.roads;
      this.buildings = event.data.buildings;
      console.log('OSM parsed:', (this.roads || []).length, 'roads,', (this.buildings || []).length, 'buildings');
      // Phase 3 will call this.renderMap() here
    };

    worker.onerror = (err) => {
      // Log all three ErrorEvent fields -- ErrorEvent does not stringify usefully on its own
      console.error('Worker error:', err.message, err.filename, err.lineno);
    };
  }
}
