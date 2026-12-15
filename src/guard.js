import { TILE } from './config.js';

const SPEED = { patrol: 30, investigate: 42, pursue: 64, return: 36 };
const RANGE = 7 * TILE; // how far the guard can see
const HALF_CONE = 0.6; // half the sight cone's width, in radians
const CATCH_DIST = 10;
export const CONE_RAYS = 24;
export const SIGHT = { range: RANGE, halfCone: HALF_CONE };

// Bring an angle into the range -PI..PI.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Turn from one angle toward another by at most `step`.
const rotateTo = (from, to, step) => {
  const diff = wrap(to - from);
  return Math.abs(diff) <= step ? to : from + Math.sign(diff) * step;
};

const toTile = (px) => Math.floor(px / TILE);
const centre = (t) => t * TILE + TILE / 2;

// A watchman. States: patrol -> investigate -> search -> return -> patrol,
// with pursue reachable from any of them once the detection meter fills.
export class Guard {
  constructor(map, waypoints) {
    this.map = map;
    this.waypoints = waypoints;
    this.onCatch = null; // set by the game
    this.reset();
  }

  reset() {
    this.x = centre(this.waypoints[0].x);
    this.y = centre(this.waypoints[0].y);
    this.wp = 1;
    this.state = 'patrol';
    this.timer = 0;
    this.meter = 0; // 0 = unaware, 0.5 = investigates, 1 = pursues
    this.facing = 0;
    this.want = 0;
    this.path = [];
    this.unseen = 0;
    this.repath = 0;
    this.lastKnown = null;
    this.dist = Infinity;
  }

  setState(state) {
    this.state = state;
    this.timer = 0;
  }

  pathTo(px, py) {
    this.path = this.map.findPath(toTile(this.x), toTile(this.y), toTile(px), toTile(py)) || [];
  }

  pathToWaypoint() {
    const wp = this.waypoints[this.wp];
    this.pathTo(centre(wp.x), centre(wp.y));
  }

  // Walk along the current path. Returns true once the end is reached.
  follow(speed, dt) {
    if (!this.path.length) return true;
    const next = this.path[0];
    const dx = centre(next.x) - this.x;
    const dy = centre(next.y) - this.y;
    const dist = Math.hypot(dx, dy);
    const step = speed * dt;
    if (dist <= step) {
      this.x = centre(next.x);
      this.y = centre(next.y);
      this.path.shift();
    } else {
      this.x += (dx / dist) * step;
      this.y += (dy / dist) * step;
      this.want = Math.atan2(dy, dx);
    }
    return this.path.length === 0;
  }

  canSee(player) {
    const dx = player.x - this.x;
    const dy = player.y - this.y;
    this.dist = Math.hypot(dx, dy);
    if (this.dist > RANGE) return false;
    if (this.dist > 12) {
      const off = Math.abs(wrap(Math.atan2(dy, dx) - this.facing));
      if (off > HALF_CONE) return false;
    }
    return this.map.lineOfSight(this.x, this.y, player.x, player.y);
  }

  update(dt, player) {
    const seen = this.canSee(player);
    if (seen) {
      // Fills faster when the player is close or moving fast, slower when sneaking.
      const nearness = 1.6 - this.dist / RANGE;
      const motion = player.sneaking ? 0.5 : player.moving ? 1.2 : 0.8;
      this.meter = Math.min(1, this.meter + nearness * motion * 0.6 * dt);
      this.lastKnown = { x: player.x, y: player.y };
      this.unseen = 0;
    } else {
      this.unseen += dt;
      if (this.state !== 'pursue') this.meter = Math.max(0, this.meter - 0.3 * dt);
    }

    if (this.state !== 'pursue') {
      if (this.meter >= 1) {
        this.setState('pursue');
        this.repath = 0;
      } else if (this.meter >= 0.5 && seen && this.state !== 'investigate') {
        this.setState('investigate');
        this.repath = 0;
      }
    }

    switch (this.state) {
      case 'patrol':
        if (!this.path.length) this.pathToWaypoint();
        if (this.follow(SPEED.patrol, dt)) this.wp = (this.wp + 1) % this.waypoints.length;
        break;

      case 'investigate':
        this.repath -= dt;
        if (this.repath <= 0) {
          this.pathTo(this.lastKnown.x, this.lastKnown.y);
          this.repath = 0.5;
        }
        if (this.follow(SPEED.investigate, dt)) this.startSearch();
        break;

      case 'search':
        this.timer += dt;
        this.want = this.searchBase + Math.sin(this.timer * 1.6) * 1.4;
        if (this.timer > 4) {
          this.setState('return');
          this.pathToWaypoint();
        }
        break;

      case 'pursue': {
        this.repath -= dt;
        if (this.repath <= 0) {
          const goal = seen ? player : this.lastKnown;
          this.pathTo(goal.x, goal.y);
          this.repath = 0.25;
        }
        let arrived = false;
        if (seen && this.dist < TILE * 1.5) {
          // Close enough to step straight at the player.
          const step = SPEED.pursue * dt;
          const nx = this.x + ((player.x - this.x) / this.dist) * step;
          const ny = this.y + ((player.y - this.y) / this.dist) * step;
          if (this.map.boxFree(nx, ny, 3, 3)) {
            this.x = nx;
            this.y = ny;
          }
        } else {
          arrived = this.follow(SPEED.pursue, dt);
        }
        if (seen) this.want = Math.atan2(player.y - this.y, player.x - this.x);
        if (seen && this.dist < CATCH_DIST) {
          if (this.onCatch) this.onCatch();
          return;
        }
        if (!seen && (this.unseen > 3 || arrived)) {
          this.meter = 0.6;
          this.startSearch();
        }
        break;
      }

      case 'return':
        if (this.follow(SPEED.return, dt)) this.setState('patrol');
        break;
    }

    this.facing = rotateTo(wrap(this.facing), wrap(this.want), 4 * dt);
  }

  startSearch() {
    this.setState('search');
    this.searchBase = this.facing;
    this.path = [];
  }

  // The edge of what the guard can see right now, as map-pixel points.
  // The first point is the guard; the rest fan out and stop at walls and crates.
  conePoints() {
    const pts = [[this.x, this.y]];
    for (let i = 0; i <= CONE_RAYS; i++) {
      const a = this.facing - HALF_CONE + (i / CONE_RAYS) * HALF_CONE * 2;
      const r = this.map.rayLength(this.x, this.y, a, RANGE);
      pts.push([this.x + Math.cos(a) * r, this.y + Math.sin(a) * r]);
    }
    return pts;
  }
}
