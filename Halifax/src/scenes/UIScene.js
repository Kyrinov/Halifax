// src/scenes/UIScene.js
// Fixed-camera HUD scene running parallel to WorldScene.
// State flows in via registry events (changedata-*). UIScene never holds a WorldScene reference
// except in the Respawn button handler.
// INFRA-03: no anims.create() calls here — no animation guard needed.
export default class UIScene extends Phaser.Scene {
  constructor() {
    super({ key: 'UI' });
  }

  create() {
    // UIScene NEVER calls this.cameras.main.startFollow() — fixed camera is default behavior.
    // All positions use this.scale.width / this.scale.height so layout is responsive.
    const W = this.scale.width;
    const H = this.scale.height;

    // =========================================================
    // HEALTH BAR — HUD-01
    // Three Graphics layers: dark background, orange ghost bar, green current bar.
    // Ghost bar lags 400ms then tweens to match current HP over 600ms.
    // =========================================================
    const BAR_X = 20, BAR_Y = 20, BAR_W = 200, BAR_H = 20;

    this._hpBarBg      = this.add.graphics();
    this._hpGhostBar   = this.add.graphics();
    this._hpCurrentBar = this.add.graphics();

    // Static dark background — drawn once (no need to redraw)
    this._hpBarBg.fillStyle(0x000000, 0.6);
    this._hpBarBg.fillRect(BAR_X - 2, BAR_Y - 2, BAR_W + 4, BAR_H + 4);

    // Read initial HP from registry (WorldScene sets it before launching UIScene).
    // Use ?? 100 in case UIScene starts before worker.onmessage resolves.
    const initHp = this.registry.get('hp') ?? 100;
    this._hpState = { ghost: initHp, current: initHp, maxHp: 100 };

    // _drawBars redraws both bar graphics from _hpState — called on every tween tick and on HP change.
    this._drawBars = () => {
      const maxHp = this._hpState.maxHp;
      this._hpGhostBar.clear();
      this._hpGhostBar.fillStyle(0xff8800, 0.7);
      this._hpGhostBar.fillRect(BAR_X, BAR_Y, BAR_W * (this._hpState.ghost / maxHp), BAR_H);

      this._hpCurrentBar.clear();
      this._hpCurrentBar.fillStyle(0x00cc66, 1);
      this._hpCurrentBar.fillRect(BAR_X, BAR_Y, BAR_W * (this._hpState.current / maxHp), BAR_H);
    };
    this._drawBars(); // render initial state immediately

    const onHpChange = (_parent, value) => {
      this._hpState.current = value;
      this._drawBars(); // green bar snaps immediately

      // Ghost bar: stop any in-progress tween, then tween to new value after 400ms delay
      if (this._ghostTween) this._ghostTween.stop();
      this._ghostTween = this.tweens.add({
        targets: this._hpState,
        ghost: value,
        duration: 600,
        delay: 400,
        ease: 'Linear',
        onUpdate: () => this._drawBars(),
      });
    };
    this.registry.events.on('changedata-hp', onHpChange);
    // Cleanup: prevent double-subscribe if UIScene is ever restarted (RESEARCH pitfall 1)
    this.events.once('shutdown', () => this.registry.events.off('changedata-hp', onHpChange));

    // =========================================================
    // KILL COUNTER + LEVEL TEXT — HUD-02
    // level = Math.floor(kills / 15) + 1
    // =========================================================
    const initKills = this.registry.get('kills') ?? 0;
    this._killText  = this.add.text(20, 55, 'Kills: ' + initKills,
      { font: '16px monospace', fill: '#ffffff' });
    this._levelText = this.add.text(20, 75, 'Level: ' + (Math.floor(initKills / 15) + 1),
      { font: '16px monospace', fill: '#ffff00' });

    const onKillsChange = (_parent, kills) => {
      this._killText.setText('Kills: ' + kills);
      this._levelText.setText('Level: ' + (Math.floor(kills / 15) + 1));
    };
    this.registry.events.on('changedata-kills', onKillsChange);
    this.events.once('shutdown', () => this.registry.events.off('changedata-kills', onKillsChange));

    // =========================================================
    // DISTRICT NAME BANNER — DIST-04
    // Centered text at 15% height. Alpha tweens: 0→1 (300ms), hold 1400ms, 1→0 (300ms) = 2s total.
    // WorldScene pre-visits 'downtown' so this banner never fires on game start.
    // =========================================================
    this._bannerText = this.add.text(
      W / 2, H * 0.15, '',
      { font: 'bold 32px sans-serif', fill: '#ffffff', stroke: '#000000', strokeThickness: 4 }
    ).setOrigin(0.5, 0.5).setAlpha(0);

    const onDistrictChange = (_parent, name) => {
      this._bannerText.setText(name);
      this.tweens.killTweensOf(this._bannerText); // cancel any in-progress banner tween
      this.tweens.add({
        targets: this._bannerText,
        alpha: { from: 0, to: 1 },
        ease: 'Linear',
        duration: 300,
        hold: 1400, // pause at alpha=1 before yoyo — see RESEARCH pitfall 7 for fallback
        yoyo: true,
        repeat: 0,
        onComplete: () => { this._bannerText.setAlpha(0); },
      });
    };
    this.registry.events.on('changedata-districtName', onDistrictChange);
    this.events.once('shutdown', () => this.registry.events.off('changedata-districtName', onDistrictChange));

    // =========================================================
    // YOU DIED OVERLAY — HUD-03
    // Fullscreen dark rectangle + "You Died" text + Respawn button.
    // All three start hidden. Shown when playerDied becomes true.
    // CRITICAL: NO this.input.enabled = false anywhere — requirement HUD-03 explicitly forbids input locking.
    // CRITICAL: Use this.add.text().setInteractive() for button — Graphics objects have no hit area (RESEARCH pitfall 5).
    // =========================================================
    this._diedOverlay = this.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.75)
      .setVisible(false);

    this._diedText = this.add.text(
      W / 2, H / 2 - 60, 'You Died',
      { font: 'bold 64px sans-serif', fill: '#ff4444' }
    ).setOrigin(0.5, 0.5).setVisible(false);

    this._respawnBtn = this.add.text(
      W / 2, H / 2 + 40, '[ Respawn ]',
      { font: '28px monospace', fill: '#ffffff', backgroundColor: '#333333', padding: { x: 16, y: 8 } }
    ).setOrigin(0.5, 0.5).setVisible(false).setInteractive();

    this._respawnBtn.on('pointerup', () => {
      // Hide overlay first
      this._diedOverlay.setVisible(false);
      this._diedText.setVisible(false);
      this._respawnBtn.setVisible(false);
      // Reset registry state (WorldScene.respawn() also sets these, belt-and-suspenders)
      this.registry.set('playerDied', false);
      this.registry.set('hp', 100);
      // Tell WorldScene to reset player position and HP
      const worldScene = this.scene.get('World');
      if (worldScene) worldScene.respawn();
    });

    const onPlayerDied = (_parent, value) => {
      if (value === true) {
        this._diedOverlay.setVisible(true);
        this._diedText.setVisible(true);
        this._respawnBtn.setVisible(true);
      }
    };
    this.registry.events.on('changedata-playerDied', onPlayerDied);
    this.events.once('shutdown', () => this.registry.events.off('changedata-playerDied', onPlayerDied));
  }
}
