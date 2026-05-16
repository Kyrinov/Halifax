// src/combat/CombatFeedback.js
// Named function exports (no class needed — stateless helpers).
// Provides hit flash tint and floating damage number VFX.
// Both functions are called from MeleeAttack.attempt() and from the bullet-enemy overlap handler.
import { HIT_FLASH_MS } from '../constants.js';

/**
 * Flash a sprite red for HIT_FLASH_MS (120ms) then clear tint.
 * Identical pattern to Player.takeDamage() — uses Phaser delayedCall, NOT setTimeout.
 * Guards sprite.active before clearing — sprite may be pooled/recycled before callback fires.
 * @param {Phaser.GameObjects.Sprite} sprite - the enemy's Phaser sprite
 * @param {Phaser.Scene} scene               - WorldScene (for time.delayedCall)
 * @param {number} [durationMs]              - optional override; defaults to HIT_FLASH_MS (120)
 */
export function hitFlash(sprite, scene, durationMs = HIT_FLASH_MS) {
  // setTint is WebGL-only — silently no-ops on Canvas renderer (acceptable for v1)
  sprite.setTint(0xff4444);
  // Use Phaser scene timer, NOT setTimeout — pauses correctly when scene pauses
  scene.time.delayedCall(durationMs, () => {
    if (sprite && sprite.active) sprite.clearTint(); // guard: sprite may be returned to pool
  });
}

/**
 * Show a floating damage number at (x, y) that rises 40px and fades to alpha 0 over 800ms.
 * Text is created in WorldScene world-space — do NOT call setScrollFactor(0).
 * Text self-destroys in onComplete; no manual cleanup needed.
 * @param {Phaser.Scene} scene - WorldScene (for add.text and tweens.add)
 * @param {number} x           - world X of hit position
 * @param {number} y           - world Y of hit position
 * @param {number} amount      - damage amount displayed as "-25"
 */
export function floatNumber(scene, x, y, amount) {
  const label = scene.add.text(x, y, `-${amount}`, {
    fontSize: '16px',
    fontFamily: 'monospace',
    color: '#ffffff',
    stroke: '#000000',
    strokeThickness: 3,
  });
  label.setOrigin(0.5, 1);
  label.setDepth(100); // render above map and sprites
  // DO NOT call setScrollFactor(0) — text must track world space, not screen space

  scene.tweens.add({
    targets: label,
    y: y - 40,
    alpha: 0,
    duration: 800,
    ease: 'Power1',
    onComplete: () => { label.destroy(); },
  });
}
