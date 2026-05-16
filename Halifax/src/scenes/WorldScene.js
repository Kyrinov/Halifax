// src/scenes/WorldScene.js -- Phase 1 stub
// Full implementation in Phase 3 (map render) and Phase 4 (player entity).
//
// INFRA-03 REMINDER: Every animation definition in this file (and all future phases)
// MUST be wrapped with:
//   if (!this.anims.exists('key')) { ... }
// Phaser's animation manager is global and survives scene restarts. Without the guard,
// restarting this scene will throw "Animation with key X already exists".
import { WORLD_W, WORLD_H, MELEE_DAMAGE, BULLET_DAMAGE } from '../constants.js';
import MeleeAttack from '../combat/MeleeAttack.js';
import Projectile from '../combat/Projectile.js';
import { hitFlash, floatNumber } from '../combat/CombatFeedback.js';
import Player from '../entities/Player.js';
import {
  DEFAULT_PLAYER_RADIUS,
  createBuildingCollisionIndex,
  findSafeSpawn,
  sanitizeRoads,
} from '../map/geometry.js';

export default class WorldScene extends Phaser.Scene {
  constructor() {
    super({ key: 'World' });
    // Phase 2: OSM data storage -- populated by Worker onmessage; consumed by Phase 3 render
    this.roads = null;
    this.buildings = null;
    this.mapTexture = null;
    this.player        = null;
    this.collisionIndex = null;
    this.debugGraphics  = null;
    this.debugEnabled   = false;
    this.spawnPoint     = null;
    this.meleeAttack    = null;
    this.projectile     = null;
    this.enemies        = [];
    this.dummyEnemies   = [];
    this.keyF           = null;
    this.keySpace       = null;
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
    this.physics.world.setBounds(0, 0, WORLD_W, WORLD_H);

    // Phase 4: WASD input bindings
    this.wasd = this.input.keyboard.addKeys({
      up:    Phaser.Input.Keyboard.KeyCodes.W,
      down:  Phaser.Input.Keyboard.KeyCodes.S,
      left:  Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    });
    this.pointer = this.input.activePointer;

    // Phase 5: Combat input — discrete action keys (JustDown prevents repeated fire while held)
    this.keyF     = this.input.keyboard.addKey('F');
    this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);

    // Phase 5: Ranged fire on left-click
    this.input.on('pointerdown', (pointer) => {
      if (!this.projectile) return; // guard — projectile not ready until worker resolves
      if (!pointer.leftButtonDown()) return;
      pointer.updateWorldPoint(this.cameras.main); // MUST call before reading worldX/worldY
      const angle = Phaser.Math.Angle.Between(
        this.player.sprite.x, this.player.sprite.y,
        pointer.worldX, pointer.worldY
      );
      this.projectile.fireAt(this.player.sprite.x, this.player.sprite.y, angle);
    });

    // Phase 2: Spawn OSM Worker after Phaser finishes loading all assets.
    // Worker path is relative to index.html / server root -- NOT to this file.
    // RESEARCH.md Pitfall 1: do NOT use './map/osmWorker.js' or '../map/osmWorker.js'.
    const worker = new Worker('src/map/osmWorker.js');

    worker.onmessage = (event) => {
      if (event.data.error) {
        console.error('OSM parse failed:', event.data.error);
        return;
      }
      this.roads = sanitizeRoads(event.data.roads, WORLD_W, WORLD_H);
      this.buildings = event.data.buildings;
      this.collisionIndex = createBuildingCollisionIndex(this.buildings);
      this.spawnPoint = findSafeSpawn(
        { x: 3800, y: 2700 },
        this.collisionIndex,
        DEFAULT_PLAYER_RADIUS,
        WORLD_W,
        WORLD_H
      );
      console.log('OSM parsed:', (this.roads || []).length, 'roads,', (this.buildings || []).length, 'buildings');
      this.renderMap();

      // Phase 4 repair: create the player after building footprints are indexed so spawn is never inside collision.
      this.player = new Player(this, this.spawnPoint.x, this.spawnPoint.y);
      this.cameras.main.centerOn(this.spawnPoint.x, this.spawnPoint.y);
      this.cameras.main.startFollow(this.player.sprite, false, 0.1, 0.1);
      console.log('Building footprint collision indexed:', this.collisionIndex.colliders.length, 'spawn:', this.spawnPoint);
      this.drawCollisionDebug();

      // Phase 5: Combat system setup — after player and collisionIndex exist
      this.meleeAttack = new MeleeAttack();
      this.projectile  = new Projectile(this);
      // Building collision is handled inside Projectile.update(delta, collisionIndex) via
      // circleIntersectsBuildings — no physics.add.overlap(bulletGroup, buildingGroup) needed.
      // No this.buildingGroup exists in WorldScene; Phase 4 uses a custom geometry index only.

      // Dummy enemy for Phase 5 smoke-testing (Phase 6 replaces this.enemies with real group)
      // 'zoimbie1_stand.png' — canonical typo spelling from spritesheet_characters.xml
      const dummySprite = this.physics.add.sprite(
        this.spawnPoint.x + 80, this.spawnPoint.y,
        'topdown', 'zoimbie1_stand.png'
      );
      this.dummyEnemies = [{
        get x() { return dummySprite.x; },
        get y() { return dummySprite.y; },
        hp: 100,
        sprite: dummySprite,
        takeDamage(amount) {
          // takeDamage ONLY decrements hp — feedback (hitFlash, floatNumber) is called
          // by WorldScene at each call site (melee dispatch and bullet-enemy overlap).
          // This matches the Phase 6 enemy API contract (real enemies won't embed feedback).
          this.hp -= amount;
          if (this.hp < 0) this.hp = 0;
        },
      }];
      this.enemies = this.dummyEnemies; // Phase 6 replaces this assignment

      // Phase 5: bullet-enemy overlap (dummy enemies use physics sprites)
      this.physics.add.overlap(
        this.projectile.bulletGroup,
        dummySprite,
        (bullet, _enemy) => {
          this.projectile.bulletGroup.killAndHide(bullet);
          bullet.body.stop();
          const enemy = this.dummyEnemies[0];
          enemy.takeDamage(BULLET_DAMAGE); // RANG-03: 15 damage on bullet hit
          // FDBK-01 + FDBK-02: feedback at ranged call site — NOT inside takeDamage
          hitFlash(enemy.sprite, this, 120);
          floatNumber(this, enemy.sprite.x, enemy.sprite.y - 20, BULLET_DAMAGE);
        },
        null,
        this
      );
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

  // Test helper: call from browser console to verify PLYR-04 and PLYR-05
  // Usage: const ws = game.scene.getScene('World'); ws.takeDamage(10);
  takeDamage(amount) {
    if (this.player) this.player.takeDamage(amount);
  }

  toggleCollisionDebug() {
    this.debugEnabled = !this.debugEnabled;
    this.drawCollisionDebug();
    return this.debugEnabled;
  }

  drawCollisionDebug() {
    if (this.debugGraphics) {
      this.debugGraphics.destroy();
      this.debugGraphics = null;
    }
    if (!this.debugEnabled || !this.collisionIndex) return;

    const gfx = this.add.graphics();
    gfx.lineStyle(1, 0x00ff88, 0.35);
    for (const collider of this.collisionIndex.colliders) {
      gfx.strokePoints(collider.points, true, true);
    }

    if (this.spawnPoint) {
      gfx.lineStyle(2, 0xffff00, 0.9);
      gfx.strokeCircle(this.spawnPoint.x, this.spawnPoint.y, DEFAULT_PLAYER_RADIUS);
    }

    this.debugGraphics = gfx;
  }

  update(_time, delta) {
    if (!this.player) return;
    this.pointer.updateWorldPoint(this.cameras.main);
    this.player.update(this.wasd, this.pointer, this.collisionIndex, delta);

    // Phase 5: Melee input — JustDown fires once per keypress regardless of hold duration
    if (this.meleeAttack && (
      Phaser.Input.Keyboard.JustDown(this.keyF) ||
      Phaser.Input.Keyboard.JustDown(this.keySpace)
    )) {
      // Snapshot hp BEFORE attempt() so we can detect which enemies were hit.
      // attempt() is called ONCE with the full array — calling it per-enemy would trigger
      // the 500ms cooldown guard on the second iteration, silently skipping all but the first.
      const hpBefore = this.enemies.map(e => e.hp);
      this.meleeAttack.attempt(this, this.player, this.enemies); // MLEE-01,02,03,04
      for (let i = 0; i < this.enemies.length; i++) {
        if (this.enemies[i].hp < hpBefore[i]) {
          // Enemy was hit — apply feedback at this call site (NOT inside takeDamage)
          hitFlash(this.enemies[i].sprite, this, 120);                                          // FDBK-01
          floatNumber(this, this.enemies[i].sprite.x, this.enemies[i].sprite.y - 20, MELEE_DAMAGE); // FDBK-02
        }
      }
    }

    // Phase 5: Projectile per-frame distance tracking, range kill, and building collision
    if (this.projectile) this.projectile.update(delta, this.collisionIndex);

    if (this.debugGraphics && this.player) {
      this.debugGraphics.clear();
      this.debugEnabled = true;
      this.drawCollisionDebug();
      this.debugGraphics.lineStyle(2, 0xff4444, 0.9);
      this.debugGraphics.strokeCircle(this.player.sprite.x, this.player.sprite.y, this.player.radius);
    }
  }
}
