import { TILE } from './config.js';
import { CONE_RAYS } from './guard.js';

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// A security camera: fixed to a wall, sweeping back and forth. If it watches the player
// long enough it raises the alarm. Turned off from the security console.
export class Camera {
  constructor(map, spec) {
    this.map = map;
    Object.assign(this, spec);
    this.reset();
  }

  reset() {
    this.clock = 0;
    this.meter = 0;
    this.enabled = true;
    this.facing = this.base;
    this.seeing = false;
  }

  canSee(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    const dist = Math.hypot(dx, dy);
    if (dist > this.range || dist < TILE) return false; // nothing right under the lens
    if (Math.abs(wrap(Math.atan2(dy, dx) - this.facing)) > this.halfCone) return false;
    return this.map.lineOfSight(this.x, this.y, player.x, player.y);
  }

  // Returns true on the frame the camera has seen enough to raise the alarm.
  update(dt, player) {
    this.clock += dt;
    if (!this.enabled) {
      this.meter = 0;
      this.seeing = false;
      return false;
    }
    this.facing = this.base + Math.sin((this.clock / this.period) * Math.PI * 2) * this.amp;
    this.seeing = this.canSee(player);
    if (this.seeing) {
      const dist = Math.hypot(player.x - this.x, player.y - this.y);
      const motion = player.sneaking ? 0.65 : player.moving ? 1 : 0.75;
      this.meter = Math.min(1, this.meter + (1.7 - dist / this.range) * motion * 0.9 * dt);
    } else {
      this.meter = Math.max(0, this.meter - 0.4 * dt);
    }
    return this.meter >= 1;
  }

  conePoints() {
    const pts = [[this.x, this.y]];
    for (let i = 0; i <= CONE_RAYS; i++) {
      const a = this.facing - this.halfCone + (i / CONE_RAYS) * this.halfCone * 2;
      const r = this.map.rayLength(this.x, this.y, a, this.range);
      pts.push([this.x + Math.cos(a) * r, this.y + Math.sin(a) * r]);
    }
    return pts;
  }
}
