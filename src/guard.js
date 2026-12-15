import { TILE } from './config.js';

const SPEED = { patrol: 30, investigate: 42, pursue: 64, return: 36 };
const RANGE = 7 * TILE; // how far the guard can see
const HALF_CONE = 0.6; // half the sight cone's width, in radians
const CATCH_DIST = 10;
const HEARING = 9 * TILE; // how far away a guard notices an Echo
const WARY_FOR = 18; // seconds a guard ignores further Echoes after falling for one
const STUN_FOR = 3;
export const CONE_RAYS = 24;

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
// with pursue reachable from any of them once the detection meter fills,
// and stunned for a few seconds if tripped.
//
// Options:
//   post      a guard with one waypoint and a post stands sentry there, facing post.facing
//   kind      'watchman' (lantern, street patrols) or 'warden' (lumen lamp, bank interior)
//   range     how far they see, in map pixels
//   halfCone  half the width of their sight, in radians
//   fill      how fast they notice you, relative to a watchman
//   leash     a tile rectangle { x0, y0, x1, y1 } they will not chase or wander outside
//   reserve   true for a guard who stays off the streets until the alarm calls them out
//   spawn     where a reserve guard comes in from, before walking to their post
//
// Guards cannot climb. Someone on the rooftops is seen only from closer, over the eaves,
// and a chasing guard runs to the foot of the nearest ladder instead.
export class Guard {
  constructor(map, waypoints, opts = {}) {
    this.map = map;
    this.waypoints = waypoints;
    this.post = opts.post || null;
    this.kind = opts.kind || 'watchman';
    this.range = opts.range || RANGE;
    this.halfCone = opts.halfCone || HALF_CONE;
    this.fill = opts.fill || 1;
    this.leash = opts.leash || null;
    this.reserve = !!opts.reserve;
    this.spawn = opts.spawn || null; // where a reserve guard appears before walking to their post
    this.onCatch = null; // set by the game
    this.reset();
  }

  reset() {
    this.active = !this.reserve;
    this.alerted = false; // set while the alarm rings: notices you faster
    this.x = centre(this.waypoints[0].x);
    this.y = centre(this.waypoints[0].y);
    this.wp = this.waypoints.length > 1 ? 1 : 0;
    this.state = 'patrol';
    this.clock = 0;
    this.waryUntil = 0;
    this.timer = 0;
    this.meter = 0; // 0 = unaware, 0.5 = investigates, 1 = pursues
    this.facing = this.post ? this.post.facing : 0;
    this.want = this.facing;
    this.path = [];
    this.unseen = 0;
    this.repath = 0;
    this.lastKnown = null;
    this.dist = Infinity;
  }

  inLeash(x, y) {
    const l = this.leash;
    if (!l) return true;
    const tx = toTile(x);
    const ty = toTile(y);
    return tx >= l.x0 && tx < l.x1 && ty >= l.y0 && ty < l.y1;
  }

  setState(state) {
    this.state = state;
    this.timer = 0;
  }

  // Head for a target, which may be up on the roofs: then it is the nearest ladder's foot.
  pathTo(px, py, level = 'ground') {
    const g = this.map.groundGoal({ x: px, y: py, level });
    this.path = this.map.findPath(toTile(this.x), toTile(this.y), toTile(g.x), toTile(g.y)) || [];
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
    if (player.hidden) return false;
    const onRoof = player.level === 'roof' || player.z > 1;
    // Up on the roofs you are over the walls, so nothing blocks the view, but you are seen only from closer.
    if (this.dist > (onRoof ? this.range * 0.75 : this.range)) return false;
    if (this.dist > 12 || onRoof) {
      const off = Math.abs(wrap(Math.atan2(dy, dx) - this.facing));
      if (off > this.halfCone) return false;
    }
    return onRoof || this.map.lineOfSight(this.x, this.y, player.x, player.y);
  }

  // An Echo went off at (x, y). A calm guard in earshot walks over to look.
  // One who fell for an Echo recently only glances that way.
  // Returns 'lured', 'wary', or null if the guard did not react.
  hear(x, y) {
    if (!['patrol', 'return', 'search'].includes(this.state)) return null;
    if (!this.inLeash(x, y)) return null;
    if (Math.hypot(x - this.x, y - this.y) > HEARING) return null;
    if (this.clock < this.waryUntil) {
      this.want = Math.atan2(y - this.y, x - this.x);
      if (this.state === 'search') this.searchBase = this.want;
      return 'wary';
    }
    this.waryUntil = this.clock + WARY_FOR;
    this.lastKnown = { x, y, level: 'ground' };
    this.setState('investigate');
    this.repath = 0;
    return 'lured';
  }

  // An alarm sent this guard to look at (x, y). Unlike an Echo, they always go.
  respond(x, y, level = 'ground') {
    if (!this.active || this.state === 'pursue' || this.state === 'stunned' || !this.inLeash(x, y)) return;
    this.lastKnown = { x, y, level };
    this.setState('investigate');
    this.repath = 0;
  }

  // An alarm told this guard exactly where the player is: give chase.
  alert(player) {
    if (!this.active || this.state === 'stunned' || !this.inLeash(player.x, player.y)) return;
    this.lastKnown = { x: player.x, y: player.y, level: player.level };
    this.meter = 1;
    this.unseen = 0;
    this.setState('pursue');
    this.repath = 0;
  }

  // Knocked off balance by a Threaded barrel: blind and still for a few seconds.
  trip() {
    this.setState('stunned');
    this.path = [];
    this.meter = 0;
  }

  // Called by the alarm: a reserve guard steps out of the watch post.
  callOut() {
    if (this.active) return;
    this.reset();
    this.active = true;
    this.alerted = true;
    if (this.spawn) {
      this.x = centre(this.spawn.x);
      this.y = centre(this.spawn.y);
    }
  }

  update(dt, player) {
    if (!this.active) {
      this.seesPlayer = false;
      return;
    }
    this.clock += dt;
    if (this.state === 'stunned') {
      this.timer += dt;
      this.dist = Math.hypot(player.x - this.x, player.y - this.y);
      if (this.timer > STUN_FOR) {
        this.meter = 0.4;
        this.startSearch();
      }
      return;
    }
    const seen = this.canSee(player);
    this.seesPlayer = seen;
    if (seen) {
      // Fills faster when the player is close or moving fast, slower when sneaking.
      const nearness = 1.6 - this.dist / this.range;
      const motion = player.sneaking ? 0.5 : player.moving ? 1.2 : 0.8;
      this.meter = Math.min(1, this.meter + nearness * motion * 0.6 * this.fill * (this.alerted ? 1.6 : 1) * dt);
      if (this.inLeash(player.x, player.y)) this.lastKnown = { x: player.x, y: player.y, level: player.level };
      this.unseen = 0;
    } else {
      this.unseen += dt;
      if (this.state !== 'pursue') this.meter = Math.max(0, this.meter - 0.3 * dt);
    }

    if (this.state !== 'pursue') {
      if (this.meter >= 1) {
        this.setState('pursue');
        this.repath = 0;
      } else if (this.meter >= 0.5 && seen && this.state !== 'investigate' && this.lastKnown) {
        this.setState('investigate');
        this.repath = 0;
      }
    }

    switch (this.state) {
      case 'patrol':
        if (!this.path.length) this.pathToWaypoint();
        if (this.follow(SPEED.patrol, dt)) {
          if (this.post) this.want = this.post.facing + Math.sin(this.clock * 0.5) * 0.3; // a sentry scans a little
          else this.wp = (this.wp + 1) % this.waypoints.length;
        }
        break;

      case 'investigate':
        this.repath -= dt;
        if (this.repath <= 0) {
          this.pathTo(this.lastKnown.x, this.lastKnown.y, this.lastKnown.level);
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
        // A leashed guard gives up at the edge of their ground.
        if (!this.inLeash(player.x, player.y)) {
          this.meter = 0.6;
          this.startSearch();
          break;
        }
        this.repath -= dt;
        if (this.repath <= 0) {
          const goal = seen ? player : this.lastKnown;
          this.pathTo(goal.x, goal.y, goal.level);
          this.repath = 0.25;
        }
        let arrived = false;
        const reachable = player.level === 'ground' && player.z < 1;
        if (seen && reachable && this.dist < TILE * 1.5) {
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
        if (seen && reachable && this.dist < CATCH_DIST) {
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
      if (this.state === 'stunned') {
        pts.push([this.x, this.y]);
        continue;
      }
      const a = this.facing - this.halfCone + (i / CONE_RAYS) * this.halfCone * 2;
      const r = this.map.rayLength(this.x, this.y, a, this.range);
      pts.push([this.x + Math.cos(a) * r, this.y + Math.sin(a) * r]);
    }
    return pts;
  }
}
