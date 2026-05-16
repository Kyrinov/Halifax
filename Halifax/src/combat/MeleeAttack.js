// src/combat/MeleeAttack.js
// Plain ES6 class — does NOT extend Phaser.Scene or any Phaser class.
// Handles melee input cooldown, arc hit-scan, damage dispatch, and melee sound.
// WorldScene owns the Key objects and calls attempt() when JustDown fires.
import { MELEE_RANGE, MELEE_ARC_DEG, MELEE_COOLDOWN_MS, MELEE_DAMAGE } from '../constants.js';

export default class MeleeAttack {
  constructor() {
    // -Infinity allows first attack immediately without waiting for cooldown
    this.lastMeleeTime = -Infinity;
  }

  /**
   * Attempt a melee swing. Called by WorldScene.update() on F or Space JustDown.
   * Cooldown guard: if called within MELEE_COOLDOWN_MS of the last swing, silently ignores.
   * @param {Phaser.Scene} scene - the WorldScene instance (for time clock and sound)
   * @param {Player} player      - Player instance; reads player.sprite.x/y/rotation
   * @param {Array} enemies      - array of objects with { x, y, takeDamage(n), sprite }
   */
  attempt(scene, player, enemies) {
    const now = scene.time.now; // Phaser clock — respects scene pause and timeScale
    if (now - this.lastMeleeTime < MELEE_COOLDOWN_MS) return; // MLEE-03: cooldown enforced
    this.lastMeleeTime = now;

    let anyHit = false;
    for (const enemy of enemies) {
      if (this._isInArc(player, enemy.x, enemy.y)) {
        enemy.takeDamage(MELEE_DAMAGE); // MLEE-04: 25 damage
        anyHit = true;
      }
    }
    // FDBK-03: sound plays only if at least one enemy was in arc
    if (anyHit) scene.sound.play('melee_hit');
  }

  /**
   * Returns true if the target position is within the melee arc sector.
   * Arc: distance <= MELEE_RANGE (70px) AND angular diff from facing <= MELEE_ARC_DEG (45deg).
   * Facing angle reconstruction: player.sprite.rotation = atan2(...) - PI/2 (set in Player.js).
   * Reverse: facingAngle = player.sprite.rotation + PI/2.
   * @param {Player} player    - Player instance
   * @param {number} targetX   - world X of target
   * @param {number} targetY   - world Y of target
   */
  _isInArc(player, targetX, targetY) {
    // MLEE-02: range check
    const dist = Phaser.Math.Distance.Between(
      player.sprite.x, player.sprite.y, targetX, targetY
    );
    if (dist > MELEE_RANGE) return false;

    // MLEE-02: arc check — reconstruct geometric facing angle from stored rotation
    const angleToTarget = Phaser.Math.Angle.Between(
      player.sprite.x, player.sprite.y, targetX, targetY
    );
    // player.sprite.rotation = Angle.Between(...) - PI/2, so facing = rotation + PI/2
    const facingAngle = player.sprite.rotation + Math.PI / 2;
    // Angle.Wrap normalizes to [-PI, PI]; RadToDeg then absolute value gives 0..180
    const diffDeg = Phaser.Math.RadToDeg(
      Math.abs(Phaser.Math.Angle.Wrap(angleToTarget - facingAngle))
    );
    return diffDeg <= MELEE_ARC_DEG; // 45 degrees half-arc = 90 degrees total swing
  }
}
