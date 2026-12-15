import { T } from './map.js';
import { TILE } from './config.js';

const RUN = 70; // map pixels per second
const SNEAK = 32;
const HALF_W = 4; // the collision box is the player's feet, smaller than a tile
const HALF_H = 3;
const BLINK_RANGE = 72; // about four and a half tiles
const BLINK_MIN = 12;
const MAX_CHARGES = 3;
const RECHARGE = 4; // seconds per charge
const CLIMB_TIME = 0.8;
const HIDE_AFTER = 0.35; // seconds standing still in a barrel before you count as hidden

// Rules only: no drawing in here. The view reads x, y, z, face and the flags.
//
// The player is on one of two levels: 'ground' (the streets and buildings' insides)
// or 'roof' (the catwalks). z is their height above the street, for the view.
export class Player {
  constructor(map, x, y) {
    this.map = map;
    this.x = x;
    this.y = y;
    this.z = 0;
    this.level = 'ground';
    this.face = { x: 0, y: 1 };
    this.moving = false;
    this.sneaking = false;
    this.charges = MAX_CHARGES;
    this.maxCharges = MAX_CHARGES;
    this.recharge = 0;
    this.climb = null; // { from, to, t } while on a ladder
    this.hidden = false;
    this.still = 0; // seconds without moving
    this.onBlink = null; // set by the view to play the effect
  }

  free(x, y) {
    return this.level === 'roof' ? this.map.roofFree(x, y, HALF_W, HALF_H) : this.map.boxFree(x, y, HALF_W, HALF_H, true);
  }

  update(dt, input) {
    if (this.charges < this.maxCharges) {
      this.recharge += dt;
      if (this.recharge >= RECHARGE) {
        this.recharge = 0;
        this.charges++;
      }
    }

    if (this.climb) {
      const c = this.climb;
      c.t = Math.min(1, c.t + dt / CLIMB_TIME);
      this.x = c.from.x + (c.to.x - c.from.x) * c.t;
      this.y = c.from.y + (c.to.y - c.from.y) * c.t;
      this.z = c.from.z + (c.to.z - c.from.z) * c.t;
      this.moving = true;
      if (c.t >= 1) {
        this.level = c.to.level;
        this.climb = null;
      }
      return;
    }

    let { dx, dy } = input;
    this.moving = dx !== 0 || dy !== 0;
    this.sneaking = input.sneak;

    if (this.moving) {
      const len = Math.hypot(dx, dy);
      dx /= len;
      dy /= len;
      this.face = { x: dx, y: dy };
      const step = (this.sneaking ? SNEAK : RUN) * dt;
      // Move on each axis separately so the player slides along walls and catwalk edges.
      if (this.free(this.x + dx * step, this.y)) this.x += dx * step;
      if (this.free(this.x, this.y + dy * step)) this.y += dy * step;
    }

    if (input.blink) this.blink();
    this.settle();
    this.still = this.moving ? 0 : this.still + dt;
  }

  // Keep z in step with where the player stands.
  settle() {
    this.z = this.level === 'roof' ? this.map.roofAtPx(this.x, this.y) : 0;
  }

  // Hidden while standing still in a rain barrel. `watched` is true if a guard can see you
  // right now: you cannot vanish in front of someone.
  updateHiding(watched) {
    const inBarrel = this.level === 'ground' && !this.climb &&
      this.map.hideSpotAt(Math.floor(this.x / TILE), Math.floor(this.y / TILE));
    if (!inBarrel || this.moving) this.hidden = false;
    else if (!this.hidden && this.still >= HIDE_AFTER && !watched) this.hidden = true;
  }

  // The ladder within reach on the player's own level, or null.
  ladderInReach() {
    if (this.climb) return null;
    const end = this.level === 'roof' ? 'top' : 'ground';
    for (const l of this.map.ladders) {
      const p = l[end];
      if (Math.hypot(this.x - (p.x + 0.5) * TILE, this.y - (p.y + 0.5) * TILE) < 0.9 * TILE) return l;
    }
    return null;
  }

  startClimb() {
    const l = this.ladderInReach();
    if (!l) return false;
    const up = this.level === 'ground';
    const top = { x: (l.top.x + 0.5) * TILE, y: (l.top.y + 0.5) * TILE, z: this.map.roofAt(l.top.x, l.top.y), level: 'roof' };
    const bottom = { x: (l.ground.x + 0.5) * TILE, y: (l.ground.y + 0.5) * TILE, z: 0, level: 'ground' };
    this.climb = { from: { x: this.x, y: this.y, z: this.z }, to: up ? top : bottom, t: 0, ladder: l };
    this.hidden = false;
    return true;
  }

  // Dash in the facing direction.
  // On the street: to the farthest spot you can stand on; walls and doors stop it, water and crates do not.
  // On the roofs: to the farthest catwalk in range. With none ahead, you drop to the street below.
  blink() {
    if (this.charges <= 0 || this.climb) return false;
    let best = null;
    let drop = null;
    for (let d = 2; d <= BLINK_RANGE; d += 2) {
      const px = this.x + this.face.x * d;
      const py = this.y + this.face.y * d;
      if (this.level === 'roof') {
        if (this.map.roofFree(px, py, HALF_W, HALF_H)) best = { x: px, y: py, d, level: 'roof' };
        else if (!drop && this.map.boxFree(px, py, HALF_W, HALF_H, true)) drop = { x: px, y: py, d, level: 'ground' };
      } else {
        const t = this.map.tileAtPx(px, py);
        if (t === T.WALL || t === T.GATE || t === T.DOOR) break;
        if (this.map.boxFree(px, py, HALF_W, HALF_H, true)) best = { x: px, y: py, d, level: 'ground' };
      }
    }
    // On a roof, prefer another catwalk ahead; drop only if the catwalk you are on ends here.
    if (this.level === 'roof' && (!best || best.d < BLINK_MIN)) best = drop;
    if (!best || best.d < BLINK_MIN) return false;
    const from = { x: this.x, y: this.y, z: this.z };
    this.x = best.x;
    this.y = best.y;
    this.level = best.level;
    this.settle();
    this.charges--;
    this.hidden = false;
    if (this.onBlink) this.onBlink(from, { x: best.x, y: best.y, z: this.z });
    return true;
  }

  moveTo(x, y) {
    this.x = x;
    this.y = y;
    this.level = 'ground';
    this.climb = null;
    this.hidden = false;
    this.z = 0;
  }
}
