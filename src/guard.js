import { PAL, TILE } from './config.js';

const SPEED = { patrol: 30, investigate: 42, pursue: 64, return: 36 };
const RANGE = 7 * TILE; // how far the guard can see
const HALF_CONE = 0.6; // half the sight cone's width, in radians
const CATCH_DIST = 10;
const CONE_RAYS = 20;

const toTile = (px) => Math.floor(px / TILE);
const centre = (t) => t * TILE + TILE / 2;

// A watchman. States: patrol -> investigate -> search -> return -> patrol,
// with pursue reachable from any of them once the detection meter fills.
export class Guard {
  constructor(scene, map, waypoints) {
    this.scene = scene;
    this.map = map;
    this.waypoints = waypoints;
    this.cone = scene.add.graphics().setDepth(5);
    this.body = scene.add.rectangle(0, 0, 8, 12, PAL.brick).setDepth(10);
    this.lantern = scene.add.rectangle(0, 0, 3, 3, PAL.gold).setDepth(11);
    this.eye = scene.add.graphics().setDepth(12);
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
    this.draw();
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
      const off = Math.abs(Phaser.Math.Angle.Wrap(Math.atan2(dy, dx) - this.facing));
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
          this.scene.onCaught();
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

    this.facing = Phaser.Math.Angle.RotateTo(this.facing, Phaser.Math.Angle.Wrap(this.want), 4 * dt);
    this.draw();
  }

  startSearch() {
    this.setState('search');
    this.searchBase = this.facing;
    this.path = [];
  }

  draw() {
    const x = Math.round(this.x);
    const y = Math.round(this.y);
    this.body.setPosition(x, y - 5);
    this.lantern.setPosition(x + Math.round(Math.cos(this.facing) * 6), y - 4 + Math.round(Math.sin(this.facing) * 6));

    // Sight cone, clipped by walls and crates so the player can read what is covered.
    const pursuing = this.state === 'pursue';
    const cone = this.cone;
    cone.clear();
    cone.fillStyle(pursuing ? PAL.rust : PAL.gold, pursuing ? 0.22 : 0.14);
    cone.beginPath();
    cone.moveTo(this.x, this.y);
    for (let i = 0; i <= CONE_RAYS; i++) {
      const a = this.facing - HALF_CONE + (i / CONE_RAYS) * HALF_CONE * 2;
      const r = this.map.rayLength(this.x, this.y, a, RANGE);
      cone.lineTo(this.x + Math.cos(a) * r, this.y + Math.sin(a) * r);
    }
    cone.closePath();
    cone.fillPath();

    // Awareness icon. Its shape changes as well as its colour:
    // hollow eye (noticing), filled eye (investigating), red diamond with a bar (pursuing).
    const eye = this.eye;
    const ey = y - 18;
    eye.clear();
    if (pursuing) {
      eye.fillStyle(PAL.rust, 1);
      eye.fillTriangle(x - 5, ey, x, ey - 6, x + 5, ey);
      eye.fillTriangle(x - 5, ey, x, ey + 6, x + 5, ey);
      eye.fillStyle(0xffffff, 1);
      eye.fillRect(x - 1, ey - 3, 2, 4);
      eye.fillRect(x - 1, ey + 2, 2, 1);
    } else if (this.meter > 0.02 || this.state !== 'patrol') {
      const alert = this.meter >= 0.5 || this.state === 'investigate' || this.state === 'search';
      if (alert) {
        eye.fillStyle(PAL.gold, 1);
        eye.fillEllipse(x, ey, 12, 7);
        eye.fillStyle(PAL.ink, 1);
        eye.fillCircle(x, ey, 2);
      } else {
        eye.lineStyle(1, PAL.gold, 1);
        eye.strokeEllipse(x, ey, 12, 7);
        eye.fillStyle(PAL.gold, 1);
        eye.fillCircle(x, ey, 1 + this.meter * 3);
      }
    }
  }
}
