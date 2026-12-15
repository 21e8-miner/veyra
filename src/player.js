import { PAL } from './config.js';
import { T } from './map.js';

const RUN = 70; // pixels per second
const SNEAK = 32;
const HALF_W = 4; // the collision box is the player's feet, smaller than a tile
const HALF_H = 3;
const BLINK_RANGE = 72; // about four and a half tiles
const BLINK_MIN = 12;
const MAX_CHARGES = 3;
const RECHARGE = 4; // seconds per charge

export class Player {
  constructor(scene, map, x, y) {
    this.scene = scene;
    this.map = map;
    this.x = x;
    this.y = y;
    this.face = { x: 0, y: 1 };
    this.moving = false;
    this.sneaking = false;
    this.charges = MAX_CHARGES;
    this.maxCharges = MAX_CHARGES;
    this.recharge = 0;

    // Placeholder art: a pale coat and a teal spark at the casting hand.
    this.body = scene.add.rectangle(x, y, 8, 12, 0xb8c0c6).setDepth(10);
    this.hand = scene.add.rectangle(x, y, 2, 2, PAL.teal).setDepth(11);
    this.keys = scene.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SHIFT,SPACE');
    this.draw();
  }

  update(dt) {
    const k = this.keys;
    let dx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let dy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    this.moving = dx !== 0 || dy !== 0;
    this.sneaking = k.SHIFT.isDown;

    if (this.moving) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      this.face = { x: dx, y: dy };
      const step = (this.sneaking ? SNEAK : RUN) * dt;
      // Move on each axis separately so the player slides along walls.
      if (this.map.boxFree(this.x + dx * step, this.y, HALF_W, HALF_H)) this.x += dx * step;
      if (this.map.boxFree(this.x, this.y + dy * step, HALF_W, HALF_H)) this.y += dy * step;
    }

    if (Phaser.Input.Keyboard.JustDown(k.SPACE)) this.blink();

    if (this.charges < this.maxCharges) {
      this.recharge += dt;
      if (this.recharge >= RECHARGE) {
        this.recharge = 0;
        this.charges++;
      }
    }
    this.draw();
  }

  // Dash in the facing direction to the farthest spot the player can stand on.
  // Walls stop it. Water and crates do not, but the landing spot must be walkable.
  blink() {
    if (this.charges <= 0) return false;
    let best = null;
    for (let d = 2; d <= BLINK_RANGE; d += 2) {
      const px = this.x + this.face.x * d;
      const py = this.y + this.face.y * d;
      if (this.map.tileAtPx(px, py) === T.WALL) break;
      if (this.map.boxFree(px, py, HALF_W, HALF_H)) best = { x: px, y: py, d };
    }
    if (!best || best.d < BLINK_MIN) return false;

    for (let i = 0; i < 6; i++) {
      const f = i / 6;
      const ghost = this.scene.add
        .rectangle(this.x + (best.x - this.x) * f, this.y + (best.y - this.y) * f - 5, 8, 12, PAL.teal, 0.6)
        .setDepth(9);
      this.scene.tweens.add({
        targets: ghost,
        alpha: 0,
        duration: 250 + i * 40,
        onComplete: () => ghost.destroy(),
      });
    }
    this.x = best.x;
    this.y = best.y;
    this.charges--;
    return true;
  }

  moveTo(x, y) {
    this.x = x;
    this.y = y;
    this.draw();
  }

  draw() {
    this.body.setPosition(Math.round(this.x), Math.round(this.y) - 5);
    this.body.setAlpha(this.sneaking ? 0.7 : 1);
    this.hand.setPosition(Math.round(this.x + this.face.x * 5), Math.round(this.y + this.face.y * 5) - 4);
    this.hand.setVisible(this.charges > 0);
  }
}
