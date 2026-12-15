import { T } from './map.js';

const RUN = 70; // map pixels per second
const SNEAK = 32;
const HALF_W = 4; // the collision box is the player's feet, smaller than a tile
const HALF_H = 3;
const BLINK_RANGE = 72; // about four and a half tiles
const BLINK_MIN = 12;
const MAX_CHARGES = 3;
const RECHARGE = 4; // seconds per charge

// Rules only: no drawing in here. The view reads x, y, face and the flags.
export class Player {
  constructor(map, x, y) {
    this.map = map;
    this.x = x;
    this.y = y;
    this.face = { x: 0, y: 1 };
    this.moving = false;
    this.sneaking = false;
    this.charges = MAX_CHARGES;
    this.maxCharges = MAX_CHARGES;
    this.recharge = 0;
    this.onBlink = null; // set by the view to play the effect
  }

  update(dt, input) {
    let { dx, dy } = input;
    this.moving = dx !== 0 || dy !== 0;
    this.sneaking = input.sneak;

    if (this.moving) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      this.face = { x: dx, y: dy };
      const step = (this.sneaking ? SNEAK : RUN) * dt;
      // Move on each axis separately so the player slides along walls.
      if (this.map.boxFree(this.x + dx * step, this.y, HALF_W, HALF_H, true)) this.x += dx * step;
      if (this.map.boxFree(this.x, this.y + dy * step, HALF_W, HALF_H, true)) this.y += dy * step;
    }

    if (input.blink) this.blink();

    if (this.charges < this.maxCharges) {
      this.recharge += dt;
      if (this.recharge >= RECHARGE) {
        this.recharge = 0;
        this.charges++;
      }
    }
  }

  // Dash in the facing direction to the farthest spot the player can stand on.
  // Walls stop it. Water and crates do not, but the landing spot must be walkable.
  blink() {
    if (this.charges <= 0) return false;
    let best = null;
    for (let d = 2; d <= BLINK_RANGE; d += 2) {
      const px = this.x + this.face.x * d;
      const py = this.y + this.face.y * d;
      const t = this.map.tileAtPx(px, py);
      if (t === T.WALL || t === T.GATE || t === T.DOOR) break;
      if (this.map.boxFree(px, py, HALF_W, HALF_H, true)) best = { x: px, y: py, d };
    }
    if (!best || best.d < BLINK_MIN) return false;
    const from = { x: this.x, y: this.y };
    this.x = best.x;
    this.y = best.y;
    this.charges--;
    if (this.onBlink) this.onBlink(from, { x: best.x, y: best.y });
    return true;
  }

  moveTo(x, y) {
    this.x = x;
    this.y = y;
  }
}
