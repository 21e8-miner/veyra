import { PAL, TILE, VIEW_W, VIEW_H } from '../config.js';
import { CityMap, PLACES, T } from '../map.js';
import { Player } from '../player.js';
import { Guard } from '../guard.js';

const centre = (t) => t * TILE + TILE / 2;
const FONT = { fontFamily: 'monospace', fontSize: '8px', color: '#f2cc77' };

export class CityScene extends Phaser.Scene {
  constructor() {
    super('city');
  }

  create() {
    this.map = new CityMap();
    this.drawMap();

    for (const l of PLACES.labels) {
      this.add.text(l.x * TILE, l.y * TILE, l.text, { ...FONT, color: '#65717a' }).setOrigin(0.5).setDepth(1);
    }

    // The goal marker: a brass diamond, the shape used for things you can interact with.
    const door = PLACES.bankDoor;
    this.goal = this.add.rectangle(centre(door.x), centre(door.y), 7, 7, PAL.brass).setAngle(45).setDepth(2);
    this.tweens.add({ targets: this.goal, scale: 1.4, duration: 600, yoyo: true, repeat: -1 });
    this.reachedGoal = false;

    this.player = new Player(this, this.map, centre(PLACES.playerStart.x), centre(PLACES.playerStart.y));
    this.guard = new Guard(this, this.map, PLACES.marketPatrol);

    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.map.w * TILE, this.map.h * TILE);
    cam.startFollow(this.player.body, true, 0.15, 0.15);

    // Interface. setScrollFactor(0) pins these to the screen instead of the world.
    this.objective = this.add.text(6, 5, 'Cross the market to the bank door without being caught', FONT)
      .setScrollFactor(0).setDepth(100);
    this.watchText = this.add.text(VIEW_W - 6, 5, '', FONT).setOrigin(1, 0).setScrollFactor(0).setDepth(100);
    this.help = this.add.text(6, VIEW_H - 12, 'Move: WASD or arrows   Sneak: Shift   Blink: Space', { ...FONT, color: '#65717a' })
      .setScrollFactor(0).setDepth(100);
    this.message = this.add.text(VIEW_W / 2, VIEW_H / 2 - 40, '', { ...FONT, backgroundColor: '#111827', padding: { x: 4, y: 3 } })
      .setOrigin(0.5).setScrollFactor(0).setDepth(101).setVisible(false);
    this.chargeIcons = this.add.graphics().setScrollFactor(0).setDepth(100);
  }

  // Paint the whole district once into a texture, then show it as a single image.
  drawMap() {
    const g = this.make.graphics({ add: false });
    const map = this.map;
    for (let ty = 0; ty < map.h; ty++) {
      for (let tx = 0; tx < map.w; tx++) {
        const t = map.tile(tx, ty);
        const x = tx * TILE;
        const y = ty * TILE;
        if (t === T.WALL) {
          g.fillStyle(PAL.slate, 1);
          g.fillRect(x, y, TILE, TILE);
          // A wall with open ground below it shows its front face: the three-quarter view.
          if (ty + 1 < map.h && map.tile(tx, ty + 1) !== T.WALL) {
            g.fillStyle(0x4b5661, 1);
            g.fillRect(x, y + 5, TILE, TILE - 5);
            if (tx % 3 === 1) {
              g.fillStyle(PAL.gold, 1);
              g.fillRect(x + 6, y + 8, 4, 5);
            }
          }
        } else if (t === T.WATER) {
          g.fillStyle(0x14304a, 1);
          g.fillRect(x, y, TILE, TILE);
          if ((tx + ty) % 3 === 0) {
            g.fillStyle(0x1d4466, 1);
            g.fillRect(x + 3, y + 7, 8, 2);
          }
        } else {
          g.fillStyle(PAL.blueBlack, 1);
          g.fillRect(x, y, TILE, TILE);
          if ((tx * 7 + ty * 13) % 5 === 0) {
            g.fillStyle(0x1e2c45, 1);
            g.fillRect(x + 4, y + 6, 6, 4);
          }
          if (t === T.BRIDGE) {
            g.fillStyle(0x6b4a3f, 1);
            g.fillRect(x, y, TILE, TILE);
            g.fillStyle(PAL.brick, 1);
            g.fillRect(x, y, 1, TILE);
          } else if (t === T.CRATE) {
            g.fillStyle(PAL.green, 1);
            g.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
            g.fillStyle(0x3d5c4e, 1);
            g.fillRect(x + 1, y + 10, TILE - 2, 5);
          } else if (t === T.TRACK) {
            g.fillStyle(PAL.iron, 1);
            g.fillRect(x, y + 3, TILE, 2);
            g.fillRect(x, y + 11, TILE, 2);
          }
        }
      }
    }
    g.generateTexture('city', map.w * TILE, map.h * TILE);
    g.destroy();
    this.add.image(0, 0, 'city').setOrigin(0).setDepth(0);
  }

  update(time, delta) {
    const dt = Math.min(delta, 50) / 1000;
    this.player.update(dt);
    this.guard.update(dt, this.player);

    if (!this.reachedGoal && Phaser.Math.Distance.Between(this.player.x, this.player.y, this.goal.x, this.goal.y) < 12) {
      this.reachedGoal = true;
      this.objective.setText('Done. The bank interior comes in a later step.');
      this.say('You reached the bank door.');
    }

    this.watchText.setText('Watch: ' + this.guard.state);
    this.drawCharges();
  }

  // Blink charges as diamonds: filled when ready, hollow when spent.
  drawCharges() {
    const g = this.chargeIcons;
    g.clear();
    for (let i = 0; i < this.player.maxCharges; i++) {
      const x = 12 + i * 14;
      const y = VIEW_H - 24;
      g.beginPath();
      g.moveTo(x, y - 5);
      g.lineTo(x + 5, y);
      g.lineTo(x, y + 5);
      g.lineTo(x - 5, y);
      g.closePath();
      if (i < this.player.charges) {
        g.fillStyle(PAL.teal, 1);
        g.fillPath();
      } else {
        g.lineStyle(1, PAL.teal, 0.7);
        g.strokePath();
      }
    }
  }

  say(text) {
    this.message.setText(text).setVisible(true);
    if (this.messageTimer) this.messageTimer.remove();
    this.messageTimer = this.time.delayedCall(2500, () => this.message.setVisible(false));
  }

  // Called by a guard that reaches the player. Nothing is lost yet: loot and heat come later.
  onCaught() {
    this.cameras.main.flash(300, 201, 79, 79);
    this.player.moveTo(centre(PLACES.playerStart.x), centre(PLACES.playerStart.y));
    this.guard.reset();
    this.say('Caught. You wake at the hideout.');
  }
}
