// src/scenes/WorldScene.js -- Phase 1 stub
// Full implementation in Phase 3 (map render) and Phase 4 (player entity).
//
// INFRA-03 REMINDER: Every animation definition in this file (and all future phases)
// MUST be wrapped with:
//   if (!this.anims.exists('key')) { ... }
// Phaser's animation manager is global and survives scene restarts. Without the guard,
// restarting this scene will throw "Animation with key X already exists".
import {
  WORLD_W, WORLD_H, MELEE_DAMAGE, BULLET_DAMAGE,
  ENEMY_BULLET_DAMAGE, SPAWN_MIN_DIST, ENEMY_ACTIVE_RANGE, ZOMBIE_CONTACT_DPS,
  DISTRICTS, DOWNTOWN_SPAWN,
} from '../constants.js';
import MeleeAttack from '../combat/MeleeAttack.js';
import Projectile from '../combat/Projectile.js';
import { hitFlash, floatNumber } from '../combat/CombatFeedback.js';
import Player from '../entities/Player.js';
import ZombieEnemy from '../entities/ZombieEnemy.js';
import RobotEnemy from '../entities/RobotEnemy.js';
import AlienEnemy from '../entities/AlienEnemy.js';
import EnemyProjectile from '../combat/EnemyProjectile.js';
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
    this.enemies              = [];
    this.zombieGroup          = null;
    this.robotGroup           = null;
    this.alienGroup           = null;
    this.enemyBulletPool      = null;
    this._zombieContactAccum  = 0; // accumulator for 10 dmg/s contact damage (ENMY-02)
    this._currentDistrict     = null;
    this._unlockedDistricts   = new Set(['downtown']);
    this._visitedDistricts    = new Set(['downtown']);
    this.keyF                 = null;
    this.keySpace             = null;
  }

  create() {
    window.halifaxWorld = this;
    window.spawnRobot = () => {
      if (!this.player) return null;
      return this.spawnEnemy('robot', this.player.sprite.x + 400, this.player.sprite.y);
    };
    window.spawnAlien = () => {
      if (!this.player) return null;
      return this.spawnEnemy('alien', this.player.sprite.x + 150, this.player.sprite.y);
    };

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
    this.input.keyboard.on('keydown-R', () => window.spawnRobot());
    this.input.keyboard.on('keydown-T', () => window.spawnAlien());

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

      // Phase 6: Real enemy physics groups — manual pool (NOT classType, see RESEARCH Pitfall 2)
      // classType would call new ZombieEnemy() with 0 args — constructor requires (scene, x, y)
      this.zombieGroup     = this.physics.add.group({ allowGravity: false, maxSize: 100 });
      this.robotGroup      = this.physics.add.group({ allowGravity: false, maxSize: 100 });
      this.alienGroup      = this.physics.add.group({ allowGravity: false, maxSize: 100 });
      this.enemyBulletPool = new EnemyProjectile(this);

      this.registry.set('kills', 0);
      this.registry.set('hp', 100);
      this.registry.set('maxHp', 100);
      this.registry.set('districtName', 'Downtown');
      this.registry.set('playerDied', false);
      this.spawnDistrictEnemies(DISTRICTS[0]); // replaces spawnInitialEnemies() — DIST-01, ENMY-08

      // Player bullet vs zombie group (RANG-03 + FDBK-01 + FDBK-02)
      this.physics.add.overlap(
        this.projectile.bulletGroup,
        this.zombieGroup,
        (bullet, enemySprite) => {
          if (!bullet.active) return;
          bullet.disableBody(true, true);
          const enemy = enemySprite.enemyRef;
          if (!enemy || !enemy.isAlive()) return;
          enemy.takeDamage(BULLET_DAMAGE);
          hitFlash(enemySprite, this, 120);
          floatNumber(this, enemySprite.x, enemySprite.y - 20, BULLET_DAMAGE);
          if (!enemy.isAlive()) {
            enemy.die();
            this.registry.inc('kills', 1);
            this._checkDistrictUnlock(this.registry.get('kills'));
          }
        },
        null,
        this
      );

      // Player bullet vs robot group
      this.physics.add.overlap(
        this.projectile.bulletGroup,
        this.robotGroup,
        (bullet, enemySprite) => {
          if (!bullet.active) return;
          bullet.disableBody(true, true);
          const enemy = enemySprite.enemyRef;
          if (!enemy || !enemy.isAlive()) return;
          enemy.takeDamage(BULLET_DAMAGE);
          hitFlash(enemySprite, this, 120);
          floatNumber(this, enemySprite.x, enemySprite.y - 20, BULLET_DAMAGE);
          if (!enemy.isAlive()) {
            enemy.die();
            this.registry.inc('kills', 1);
            this._checkDistrictUnlock(this.registry.get('kills'));
          }
        },
        null,
        this
      );

      // Player bullet vs alien group
      this.physics.add.overlap(
        this.projectile.bulletGroup,
        this.alienGroup,
        (bullet, enemySprite) => {
          if (!bullet.active) return;
          bullet.disableBody(true, true);
          const enemy = enemySprite.enemyRef;
          if (!enemy || !enemy.isAlive()) return;
          enemy.takeDamage(BULLET_DAMAGE);
          hitFlash(enemySprite, this, 120);
          floatNumber(this, enemySprite.x, enemySprite.y - 20, BULLET_DAMAGE);
          if (!enemy.isAlive()) {
            enemy.die();
            this.registry.inc('kills', 1);
            this._checkDistrictUnlock(this.registry.get('kills'));
          }
        },
        null,
        this
      );

      // Enemy bullet vs player (robot attacks — ENMY-03)
      this.physics.add.overlap(
        this.enemyBulletPool.bulletGroup,
        this.player.sprite,
        (enemyBullet, _playerSprite) => {
          if (!enemyBullet.active) return;
          enemyBullet.disableBody(true, true);
          this.player.takeDamage(ENEMY_BULLET_DAMAGE);
          this.registry.set('hp', this.player.hp);
          if (this.player.hp === 0 && !this.registry.get('playerDied')) {
            this.registry.set('playerDied', true);
          }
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

  /**
   * Spawn an enemy of the given type at world position (x, y).
   * Manual pool: creates instance, adds sprite to physics group, sets enemyRef back-reference.
   * Returns enemy instance or null if x/y is invalid.
   * ENMY-08: type is 'zombie' | 'robot' | 'alien'
   */
  spawnEnemy(type, x, y) {
    const map = {
      zombie: { group: this.zombieGroup, Cls: ZombieEnemy },
      robot:  { group: this.robotGroup,  Cls: RobotEnemy  },
      alien:  { group: this.alienGroup,  Cls: AlienEnemy  },
    };
    const entry = map[type];
    if (!entry) return null;
    const enemy = new entry.Cls(this, x, y);
    entry.group.add(enemy.sprite);
    // Back-reference lets overlap callbacks reach the enemy instance from the sprite
    enemy.sprite.enemyRef = enemy;
    return enemy;
  }

  /**
   * Spawn initial Downtown zombies for Phase 6 smoke test.
   * ENMY-01: each zombie must be >= SPAWN_MIN_DIST (400px) from player position.
   * ENMY-08: Downtown only spawns zombies in Phase 6.
   */
  spawnInitialEnemies() {
    const px = this.spawnPoint ? this.spawnPoint.x : 3800;
    const py = this.spawnPoint ? this.spawnPoint.y : 2700;

    // Candidate positions scattered around Downtown center
    const candidates = [
      { x: px + 500, y: py },
      { x: px - 500, y: py + 100 },
      { x: px + 300, y: py - 450 },
      { x: px - 250, y: py - 500 },
      { x: px + 600, y: py + 400 },
      { x: px - 600, y: py - 300 },
      { x: px + 100, y: py + 600 },
      { x: px - 400, y: py + 500 },
    ];

    let spawned = 0;
    for (const pos of candidates) {
      if (spawned >= 5) break;
      const dist = Phaser.Math.Distance.Between(px, py, pos.x, pos.y);
      if (dist < SPAWN_MIN_DIST) continue;
      // Clamp within world bounds (WORLD_W x WORLD_H)
      const cx = Phaser.Math.Clamp(pos.x, 50, WORLD_W - 50);
      const cy = Phaser.Math.Clamp(pos.y, 50, WORLD_H - 50);
      this.spawnEnemy('zombie', cx, cy);
      spawned++;
    }
    console.log(`Phase 6: spawned ${spawned} Downtown zombies`);
  }

  /**
   * Returns flat array of active enemy instances within ENEMY_ACTIVE_RANGE of player.
   * Enemies beyond ENEMY_ACTIVE_RANGE are frozen (disableBody) to skip AI ticks.
   * Called once per frame in update() — result stored in this.enemies each frame.
   * ENMY-07: spatial activation gate.
   */
  getAllActiveEnemies() {
    if (!this.player) return [];
    const active = [];
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    for (const group of [this.zombieGroup, this.robotGroup, this.alienGroup]) {
      if (!group) continue;
      group.children.each(sprite => {
        const enemy = sprite.enemyRef;
        if (!enemy) return;
        if (!enemy.isAlive()) return;
        const dist = Phaser.Math.Distance.Between(px, py, sprite.x, sprite.y);
        if (dist > ENEMY_ACTIVE_RANGE) {
          if (sprite.active) {
            sprite.disableBody(true, true); // freeze and hide
            sprite.setActive(false);
          }
        } else {
          if (!sprite.active) {
            sprite.enableBody(true, sprite.x, sprite.y, true, true);
            sprite.setActive(true);
          }
          active.push(enemy);
        }
      });
    }
    return active;
  }

  update(_time, delta) {
    if (!this.player) return;
    this.pointer.updateWorldPoint(this.cameras.main);
    this.player.update(this.wasd, this.pointer, this.collisionIndex, delta);
    this._checkDistrict(); // DIST-01/04: per-frame AABB detection

    // Phase 6: Spatial gate + AI update for all active enemies (ENMY-07 + ENMY-05)
    const activeEnemies = this.getAllActiveEnemies();
    this.enemies = activeEnemies; // keep this.enemies current for melee dispatch

    for (const enemy of activeEnemies) {
      enemy.update(delta, this.player, this.collisionIndex, activeEnemies);
    }

    // Zombie contact damage: 10 dmg/s accumulator (ZOMBIE_CONTACT_DPS)
    // Only applies when zombie is in ATTACK state and within attackRadius (30px) of player
    for (const enemy of activeEnemies) {
      if (!(enemy instanceof ZombieEnemy)) continue;
      if (enemy.state !== 'ATTACK') continue;
      const dist = Phaser.Math.Distance.Between(
        this.player.sprite.x, this.player.sprite.y,
        enemy.sprite.x, enemy.sprite.y
      );
      if (dist < enemy.config.attackRadius) {
        this._zombieContactAccum += ZOMBIE_CONTACT_DPS * (delta / 1000);
        if (this._zombieContactAccum >= 1) {
          const dmg = Math.floor(this._zombieContactAccum);
          this._zombieContactAccum -= dmg;
          this.player.takeDamage(dmg);
          this.registry.set('hp', this.player.hp);
          if (this.player.hp === 0 && !this.registry.get('playerDied')) {
            this.registry.set('playerDied', true);
          }
        }
      }
    }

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
          if (!this.enemies[i].isAlive()) {
            this.enemies[i].die();
            this.registry.inc('kills', 1);
            this._checkDistrictUnlock(this.registry.get('kills'));
          }
        }
      }
    }

    // Phase 5: Projectile per-frame distance tracking, range kill, and building collision
    if (this.projectile) this.projectile.update(delta, this.collisionIndex);

    // Phase 6: Enemy bullet per-frame tracking (range kill, building collision) — ENMY-03
    if (this.enemyBulletPool) this.enemyBulletPool.update(delta, this.collisionIndex);

    if (this.debugGraphics && this.player) {
      this.debugGraphics.clear();
      this.debugEnabled = true;
      this.drawCollisionDebug();
      this.debugGraphics.lineStyle(2, 0xff4444, 0.9);
      this.debugGraphics.strokeCircle(this.player.sprite.x, this.player.sprite.y, this.player.radius);
    }
  }

  /**
   * Replace spawnInitialEnemies() — reads district config to scatter enemies within district bounds.
   * Uses Phaser.Math.Between for uniform random positions; guards against player proximity.
   * DIST-01, ENMY-08
   */
  spawnDistrictEnemies(district) {
    const padding = 100; // px — keep enemies away from district edges
    for (const entry of district.enemies) {
      let spawned = 0;
      let attempts = 0;
      while (spawned < entry.count && attempts < 30) {
        attempts++;
        const x = Phaser.Math.Between(district.x1 + padding, district.x2 - padding);
        const y = Phaser.Math.Between(district.y1 + padding, district.y2 - padding);
        const dist = Phaser.Math.Distance.Between(
          this.player.sprite.x, this.player.sprite.y, x, y
        );
        if (dist < SPAWN_MIN_DIST) continue;
        this.spawnEnemy(entry.type, x, y);
        spawned++;
      }
    }
    console.log(`Phase 7: spawned enemies in district '${district.id}'`);
  }

  /**
   * Per-frame AABB district detection. Skips locked districts.
   * Emits registry.set('districtName', name) only on FIRST entry to a district.
   * DIST-04: WorldScene owns visited state so UIScene does not need to track "already shown".
   * Guard: returns early if player not yet created.
   */
  _checkDistrict() {
    if (!this.player) return;
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    for (const district of DISTRICTS) {
      if (!this._unlockedDistricts.has(district.id)) continue;
      // Exclusive upper bound prevents double-match at exact border pixel
      if (px >= district.x1 && px < district.x2 && py >= district.y1 && py < district.y2) {
        if (this._currentDistrict !== district.id) {
          this._currentDistrict = district.id;
          if (!this._visitedDistricts.has(district.id)) {
            this._visitedDistricts.add(district.id);
            this.registry.set('districtName', district.name); // triggers UIScene banner
          }
        }
        return;
      }
    }
  }

  /**
   * Called after every registry.inc('kills', 1).
   * Finds the next locked district whose killThreshold has been reached and unlocks it.
   * Unlocking spawns district enemies immediately; banner fires when player walks in.
   * DIST-03: sequential unlock order follows DISTRICTS array index.
   */
  _checkDistrictUnlock(kills) {
    for (const district of DISTRICTS) {
      if (this._unlockedDistricts.has(district.id)) continue;
      if (kills >= district.killThreshold) {
        this._unlockedDistricts.add(district.id);
        this.spawnDistrictEnemies(district);
        console.log(`Phase 7: unlocked district '${district.id}' at ${kills} kills`);
      }
    }
  }

  /**
   * Called by UIScene Respawn button — resets player state without scene restart.
   * Does NOT call this.scene.restart() — avoids re-running OSM worker and double-registering overlaps.
   * HUD-03, DIST-02
   */
  respawn() {
    this.player.hp = 100;
    this.registry.set('hp', 100);
    this.registry.set('playerDied', false);
    const spawnX = this.spawnPoint ? this.spawnPoint.x : DOWNTOWN_SPAWN.x;
    const spawnY = this.spawnPoint ? this.spawnPoint.y : DOWNTOWN_SPAWN.y;
    this.player.sprite.setPosition(spawnX, spawnY);
    this._zombieContactAccum = 0;
    // Camera follow resumes automatically — startFollow() already set in worker.onmessage
    console.log('Phase 7: player respawned at', spawnX, spawnY);
  }
}
