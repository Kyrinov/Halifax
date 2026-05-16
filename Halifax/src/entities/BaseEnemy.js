// src/entities/BaseEnemy.js
// Plain ES6 class — does NOT extend Phaser.GameObjects.Sprite or any Phaser class.
// Wraps scene.physics.add.sprite; owns FSM state, HP, building collision, separation steering.
// WorldScene creates instances manually: new ZombieEnemy(scene, x, y); group.add(enemy.sprite)
// CRITICAL: Do NOT use classType in physics.add.group — Phaser would call constructor with 0 args.
import { circleIntersectsBuildings } from '../map/geometry.js';

export const ENEMY_STATE = Object.freeze({
  PATROL: 'PATROL',
  CHASE:  'CHASE',
  ATTACK: 'ATTACK',
});

export default class BaseEnemy {
  /**
   * @param {Phaser.Scene} scene
   * @param {number} x
   * @param {number} y
   * @param {object} config  { textureKey, frameKey, speed, hp, radius, alertRadius, attackRadius, attackInterval }
   */
  constructor(scene, x, y, config) {
    this.scene  = scene;
    this.config = config;
    this.hp     = config.hp;
    this.radius = config.radius || 14;
    this.state  = ENEMY_STATE.PATROL;
    this.lastAttackTime = -Infinity;

    this.sprite = scene.physics.add.sprite(x, y, config.textureKey, config.frameKey);
    this.sprite.setCollideWorldBounds(true);
    // Circle body centered on sprite: offsetX/Y centers the 14px radius in a ~32px frame
    this.sprite.body.setCircle(this.radius, 16 - this.radius, 16 - this.radius);
  }

  get x() { return this.sprite.x; }
  get y() { return this.sprite.y; }

  /**
   * Reduce HP. Does NOT call hitFlash or floatNumber — feedback is WorldScene's responsibility.
   * Phase 5 contract: feedback called at WorldScene call site, never inside takeDamage.
   */
  takeDamage(amount) {
    this.hp -= amount;
    if (this.hp < 0) this.hp = 0;
  }

  isAlive() { return this.hp > 0; }

  die() {
    this.hp = 0;
    this.sprite.disableBody(true, true); // return to pool: disableGameObject=true, hideGameObject=true
  }

  /**
   * Call from WorldScene.update() every frame.
   * @param {number} delta               - frame delta in ms
   * @param {object} player              - Player instance with .sprite.x / .sprite.y
   * @param {object|null} collisionIndex - building spatial grid from createBuildingCollisionIndex()
   * @param {BaseEnemy[]} activeNeighbors - all active enemy instances for separation steering
   */
  update(delta, player, collisionIndex, activeNeighbors) {
    if (!this.sprite.active) return; // FIRST: skip pooled/dead sprites entirely

    const distToPlayer = Phaser.Math.Distance.Between(
      this.sprite.x, this.sprite.y,
      player.sprite.x, player.sprite.y
    );

    // FSM transitions — checked every frame, most-specific condition wins
    if (distToPlayer <= this.config.attackRadius) {
      this.state = ENEMY_STATE.ATTACK;
    } else if (distToPlayer <= this.config.alertRadius) {
      this.state = ENEMY_STATE.CHASE;
    } else {
      this.state = ENEMY_STATE.PATROL;
    }

    // FSM actions — subclasses override _patrol and _attack
    switch (this.state) {
      case ENEMY_STATE.PATROL: this._patrol(delta); break;
      case ENEMY_STATE.CHASE:  this._chase(player); break;
      case ENEMY_STATE.ATTACK: this._attack(player, delta); break;
    }

    // Building collision AFTER FSM sets velocity — axis-separated same as Player.moveWithFootprintCollision
    if (collisionIndex) {
      this._applyBuildingCollision(collisionIndex, delta);
    }

    // Separation steering LAST — adds to velocity set by FSM; must not precede setVelocity calls
    this._separate(activeNeighbors);
  }

  _chase(player) {
    const angle = Phaser.Math.Angle.Between(
      this.sprite.x, this.sprite.y,
      player.sprite.x, player.sprite.y
    );
    this.sprite.setVelocity(
      Math.cos(angle) * this.config.speed,
      Math.sin(angle) * this.config.speed
    );
    this.sprite.rotation = angle;
  }

  // Default patrol: stop. Override in ZombieEnemy for random wander.
  _patrol(delta) {
    this.sprite.setVelocity(0, 0);
  }

  // Default attack: no-op. Override in subclasses.
  _attack(player, delta) {}

  _applyBuildingCollision(collisionIndex, delta) {
    const vx = this.sprite.body.velocity.x;
    const vy = this.sprite.body.velocity.y;
    const dt = delta / 1000;

    // X axis: project forward, zero X velocity if blocked
    const nextX = this.sprite.x + vx * dt;
    if (circleIntersectsBuildings(collisionIndex, nextX, this.sprite.y, this.radius)) {
      this.sprite.setVelocityX(0);
    }
    // Y axis: project forward independently, zero Y velocity if blocked
    const nextY = this.sprite.y + vy * dt;
    if (circleIntersectsBuildings(collisionIndex, this.sprite.x, nextY, this.radius)) {
      this.sprite.setVelocityY(0);
    }
  }

  _separate(neighbors) {
    const REPULSION_RADIUS   = 40;  // px — enemies within this distance push each other
    const REPULSION_STRENGTH = 80;  // px/s added to velocity per overlapping neighbor
    let rx = 0, ry = 0;
    for (const other of neighbors) {
      if (other === this || !other.sprite.active) continue;
      const dx   = this.sprite.x - other.sprite.x;
      const dy   = this.sprite.y - other.sprite.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < REPULSION_RADIUS && dist > 0) {
        rx += (dx / dist) * REPULSION_STRENGTH;
        ry += (dy / dist) * REPULSION_STRENGTH;
      }
    }
    // Add repulsion on top of FSM velocity — no setVelocity, just additive nudge
    if (rx !== 0 || ry !== 0) {
      this.sprite.body.velocity.x += rx;
      this.sprite.body.velocity.y += ry;
    }
  }
}
