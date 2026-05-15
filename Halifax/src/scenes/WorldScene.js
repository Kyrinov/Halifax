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
    this.mapTexture = null;
  }

  create() {
    // Phase 3: RenderTexture replaces the green rectangle background
    this.mapTexture = this.add.renderTexture(0, 0, WORLD_W, WORLD_H);
    this.mapTexture.setOrigin(0, 0);   // CRITICAL: default origin is (0.5,0.5); omitting shifts map by (WORLD_W/2, WORLD_H/2)
    this.mapTexture.fill(0x1a1a2e);    // dark background before roads/buildings arrive

    // Optional GPU guard: warn if hardware MAX_TEXTURE_SIZE < world size
    const renderer = this.renderer;
    if (renderer.gl) {
      const maxTex = renderer.gl.getParameter(renderer.gl.MAX_TEXTURE_SIZE);
      if (maxTex < Math.max(WORLD_W, WORLD_H)) {
        console.warn(`GPU MAX_TEXTURE_SIZE (${maxTex}) < world size. Map may not render correctly.`);
      }
    }

    // Clamp camera to world edges -- prevents black void at boundaries
    this.cameras.main.setBounds(0, 0, WORLD_W, WORLD_H);

    // Center camera on world (no player to follow yet -- Phase 4 adds camera.startFollow)
    this.cameras.main.centerOn(WORLD_W / 2, WORLD_H / 2);

    // Phase 3: arrow-key pan for world verification (Phase 4 replaces with cam.startFollow)
    this.cursors = this.input.keyboard.createCursorKeys();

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
      this.renderMap();
    };

    worker.onerror = (err) => {
      // Log all three ErrorEvent fields -- ErrorEvent does not stringify usefully on its own
      console.error('Worker error:', err.message, err.filename, err.lineno);
    };
  }

  renderMap() {
    // Road style lookup — wider/brighter lines for higher-classification roads
    const ROAD_STYLE = {
      primary:      { width: 4, color: 0xcccccc },
      secondary:    { width: 3, color: 0xaaaaaa },
      tertiary:     { width: 2, color: 0x888888 },
      residential:  { width: 2, color: 0x777777 },
      unclassified: { width: 1, color: 0x666666 },
      pedestrian:   { width: 1, color: 0x555555 },
    };
    const DEFAULT_STYLE = { width: 2, color: 0x888888 };

    const gfx = this.add.graphics();

    // Buildings: filled polygons drawn first so roads render on top
    gfx.fillStyle(0x2a2a4a, 1);
    for (const b of this.buildings) {
      gfx.fillPoints(b.points, true, true);
      // fillPoints(points, closeShape=true, closePath=true) -- buildings are CLOSED polygons
    }

    // Building outlines (subtle, for visual clarity)
    gfx.lineStyle(1, 0x4444aa, 0.5);
    for (const b of this.buildings) {
      gfx.strokePoints(b.points, true, true);
    }

    // Roads: open polylines on top of buildings
    for (const road of this.roads) {
      const style = ROAD_STYLE[road.highway] || DEFAULT_STYLE;
      gfx.lineStyle(style.width, style.color, 1);
      gfx.strokePoints(road.points, false, false);
      // strokePoints(points, closeShape=false, closePath=false) -- roads are OPEN polylines
      // Setting either arg to true adds a spurious closing segment back to road start
    }

    // Bake into RenderTexture (Phaser 3: rt.draw() is IMMEDIATE -- no .render() call needed)
    this.mapTexture.draw(gfx, 0, 0);
    // Destroy Graphics after baking -- leaving it alive causes double-render every frame
    gfx.destroy();
  }

  update() {
    // Phase 3: temporary arrow-key camera pan for world verification
    // Phase 4 replaces this block with: this.cameras.main.startFollow(player, false, 0.1, 0.1)
    const CAM_SPEED = 8;
    const cam = this.cameras.main;
    if (this.cursors.left.isDown)  cam.scrollX -= CAM_SPEED;
    if (this.cursors.right.isDown) cam.scrollX += CAM_SPEED;
    if (this.cursors.up.isDown)    cam.scrollY -= CAM_SPEED;
    if (this.cursors.down.isDown)  cam.scrollY += CAM_SPEED;
    // setBounds() (set in create()) clamps scrollX/Y automatically -- no Math.clamp needed
  }
}
