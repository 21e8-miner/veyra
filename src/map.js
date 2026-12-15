import { TILE } from './config.js';

export const MAP_W = 90;
export const MAP_H = 51;

export const T = { GROUND: 0, WALL: 1, WATER: 2, BRIDGE: 3, CRATE: 4, TRACK: 5, GATE: 6 };

// Named places, in tile coordinates. Scenes read these instead of hard-coding numbers.
export const PLACES = {
  playerStart: { x: 15, y: 42 },
  goal: { x: 86, y: 6 }, // inside the bank's service yard
  sentryPost: { x: 87, y: 15, facing: Math.PI }, // faces west along Ledger Street
  bankDoor: { x: 74, y: 14 },
  marketPatrol: [
    { x: 32, y: 19 },
    { x: 57, y: 19 },
    { x: 57, y: 25 },
    { x: 32, y: 25 },
  ],
};

const REGIONS = [
  { name: 'Market Square', x0: 30, x1: 59, y0: 18, y1: 31 },
  { name: 'Coil Lane', x0: 1, x1: 25, y0: 24, y1: 25 },
  { name: 'Clock Arcade', x0: 30, x1: 59, y0: 1, y1: 13 },
  { name: 'Service Yard', x0: 85, x1: 88, y0: 1, y1: 13 },
  { name: 'Ledger Street', x0: 60, x1: 88, y0: 14, y1: 17 },
  { name: 'Canal Steps', x0: 40, x1: 49, y0: 36, y1: 49 },
  { name: 'Tram Stop', x0: 60, x1: 88, y0: 36, y1: 49 },
  { name: 'Repair Yard', x0: 14, x1: 29, y0: 36, y1: 49 },
];

// Brassmarket: a 3 x 3 grid of blocks with streets and alleys between them.
export class CityMap {
  constructor() {
    this.w = MAP_W;
    this.h = MAP_H;
    this.grid = new Uint8Array(MAP_W * MAP_H);
    this.build();
  }

  rect(x, y, w, h, t) {
    for (let ty = y; ty < y + h; ty++) {
      for (let tx = x; tx < x + w; tx++) this.grid[ty * this.w + tx] = t;
    }
  }

  build() {
    const { GROUND, WALL, WATER, BRIDGE, CRATE, TRACK } = T;
    this.buildings = []; // what the renderer turns into houses
    this.props = []; // stalls and crate stacks
    const B = (x, y, w, h, kind, height) => {
      this.rect(x, y, w, h, WALL);
      this.buildings.push({ x, y, w, h, kind, height });
    };
    const P = (x, y, w, h, kind) => {
      this.rect(x, y, w, h, CRATE);
      this.props.push({ x, y, w, h, kind });
    };

    this.rect(0, 0, MAP_W, MAP_H, WALL);
    this.rect(1, 1, MAP_W - 2, MAP_H - 2, GROUND);

    // Top row: tenements (split by an alley), clock arcade (with a passage), bank.
    B(2, 2, 11, 12, 'tenementA', 5.6);
    B(15, 2, 11, 12, 'tenementB', 6.4);
    B(30, 2, 13, 10, 'arcadeTower', 4.6);
    B(47, 2, 13, 10, 'arcade', 4.6);
    B(64, 1, 21, 13, 'bank', 6);

    // Middle row: Coil Lane shops, the open market square, the watch post block.
    B(2, 18, 24, 6, 'shopA', 3.8);
    B(2, 26, 24, 6, 'shopB', 4.2);
    B(64, 18, 14, 14, 'watch', 4.6);
    B(80, 18, 8, 14, 'house', 4);
    for (const sy of [21, 27]) {
      for (const sx of [34, 42, 50]) P(sx, sy, 4, 2, 'stall');
    }

    // Bottom row: hideout and repair yard, canal with a bridge, tram stop.
    B(2, 38, 12, 9, 'hideout', 3.6);
    P(16, 38, 2, 2, 'crates');
    P(20, 44, 3, 2, 'crates');
    P(22, 39, 2, 1, 'crates');
    B(30, 38, 10, 9, 'warehouseA', 4.2);
    B(50, 38, 9, 9, 'warehouseB', 4.6);
    this.rect(42, 36, 6, 14, WATER);
    this.rect(42, 41, 6, 2, BRIDGE);
    // Two quay stones narrow the canal to three tiles: a gap Blink can cross.
    this.rect(42, 46, 1, 2, GROUND);
    this.rect(46, 46, 2, 2, GROUND);
    B(64, 38, 10, 4, 'tramstop', 3);
    this.rect(64, 44, 24, 2, TRACK);
    P(79, 44, 7, 2, 'tram'); // parked on the rails

    // The bank's service yard is shut by an iron gate. You can see and Thread through
    // its bars, but not walk or Blink through. Its lever is inside, on the far wall.
    this.gate = { x: 85, y: 13, w: 4, open: false };
    this.rect(this.gate.x, this.gate.y, this.gate.w, 1, T.GATE);

    // Things Thread can pull: the gate lever, and a loose barrel beside each market stall.
    this.threadTargets = [{ id: 'lever', kind: 'lever', x: 88.6 * TILE, y: 10.5 * TILE }];
    this.props.filter((p) => p.kind === 'stall').forEach((p, i) => {
      p.side = i % 2 ? 1 : -1; // which end the vendor and barrel stand at
      p.barrel = { x: p.x + p.w / 2 + p.side * (p.w / 2 - 0.5), y: p.y + p.h / 2 - 0.55 };
      this.threadTargets.push({ id: 'barrel' + i, kind: 'barrel', x: p.barrel.x * TILE, y: p.barrel.y * TILE });
    });
  }

  setGate(open) {
    const g = this.gate;
    g.open = open;
    this.rect(g.x, g.y, g.w, 1, open ? T.GROUND : T.GATE);
  }

  // The name shown in the interface for where the player is standing.
  regionAt(tx, ty) {
    for (const r of REGIONS) {
      if (tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1) return r.name;
    }
    return 'Brassmarket';
  }

  tile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return T.WALL;
    return this.grid[ty * this.w + tx];
  }

  tileAtPx(x, y) {
    return this.tile(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  walkable(t) {
    return t === T.GROUND || t === T.BRIDGE || t === T.TRACK;
  }

  // True when a box centred on (x, y) stands entirely on walkable tiles.
  // The box must be smaller than a tile, so checking its corners is enough.
  boxFree(x, y, hw, hh) {
    return (
      this.walkable(this.tileAtPx(x - hw, y - hh)) &&
      this.walkable(this.tileAtPx(x + hw, y - hh)) &&
      this.walkable(this.tileAtPx(x - hw, y + hh)) &&
      this.walkable(this.tileAtPx(x + hw, y + hh))
    );
  }

  blocksSightPx(x, y) {
    const t = this.tileAtPx(x, y);
    return t === T.WALL || t === T.CRATE;
  }

  // How far a sight ray travels from (x, y) before it hits a wall or crate.
  rayLength(x, y, angle, max) {
    const cx = Math.cos(angle);
    const cy = Math.sin(angle);
    for (let d = 4; d <= max; d += 4) {
      if (this.blocksSightPx(x + cx * d, y + cy * d)) return d;
    }
    return max;
  }

  // Can (x0, y0) see (x1, y1)? With `toObject`, the tile the target sits in is ignored,
  // so you can see a barrel that is itself standing on a blocked tile.
  lineOfSight(x0, y0, x1, y1, toObject = false) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
    const tx = Math.floor(x1 / TILE);
    const ty = Math.floor(y1 / TILE);
    for (let i = 1; i < n; i++) {
      const f = i / n;
      const x = x0 + (x1 - x0) * f;
      const y = y0 + (y1 - y0) * f;
      if (toObject && Math.floor(x / TILE) === tx && Math.floor(y / TILE) === ty) continue;
      if (this.blocksSightPx(x, y)) return false;
    }
    return true;
  }

  // Breadth-first search over walkable tiles. Takes and returns tile coordinates.
  // Returns the steps after the start tile, an empty list if already there, or null if unreachable.
  findPath(sx, sy, tx, ty) {
    if (sx === tx && sy === ty) return [];
    if (!this.walkable(this.tile(tx, ty))) return null;
    const w = this.w;
    const prev = new Int32Array(w * this.h).fill(-1);
    const start = sy * w + sx;
    const goal = ty * w + tx;
    const queue = [start];
    prev[start] = start;
    for (let head = 0; head < queue.length; head++) {
      const cur = queue[head];
      if (cur === goal) break;
      const cx = cur % w;
      const cy = (cur - cx) / w;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (!this.walkable(this.tile(nx, ny))) continue;
        const ni = ny * w + nx;
        if (prev[ni] !== -1) continue;
        prev[ni] = cur;
        queue.push(ni);
      }
    }
    if (prev[goal] === -1) return null;
    const path = [];
    for (let cur = goal; cur !== start; cur = prev[cur]) {
      path.push({ x: cur % w, y: Math.floor(cur / w) });
    }
    return path.reverse();
  }
}
