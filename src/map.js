import { TILE } from './config.js';

export const MAP_W = 90;
export const MAP_H = 51;

export const T = { GROUND: 0, WALL: 1, WATER: 2, BRIDGE: 3, CRATE: 4, TRACK: 5 };

// Named places, in tile coordinates. Scenes read these instead of hard-coding numbers.
export const PLACES = {
  playerStart: { x: 15, y: 42 },
  bankDoor: { x: 74, y: 14 },
  marketPatrol: [
    { x: 32, y: 19 },
    { x: 57, y: 19 },
    { x: 57, y: 25 },
    { x: 32, y: 25 },
  ],
  labels: [
    { x: 8, y: 37, text: 'HIDEOUT' },
    { x: 45, y: 24, text: 'MARKET SQUARE' },
    { x: 74, y: 8, text: 'BANK OF THE VEIL' },
    { x: 45, y: 7, text: 'CLOCK ARCADE' },
    { x: 14, y: 24.5, text: 'COIL LANE' },
    { x: 76, y: 43, text: 'TRAM STOP' },
  ],
};

// Grey-box Brassmarket: a 3 x 3 grid of blocks with streets and alleys between them.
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
    this.rect(0, 0, MAP_W, MAP_H, WALL);
    this.rect(1, 1, MAP_W - 2, MAP_H - 2, GROUND);

    // Top row: tenements (split by an alley), clock arcade (with a passage), bank.
    this.rect(2, 2, 11, 12, WALL);
    this.rect(15, 2, 11, 12, WALL);
    this.rect(30, 2, 13, 10, WALL);
    this.rect(47, 2, 13, 10, WALL);
    this.rect(64, 2, 21, 12, WALL);

    // Middle row: Coil Lane shops, the open market square, the watch post block.
    this.rect(2, 18, 24, 6, WALL);
    this.rect(2, 26, 24, 6, WALL);
    this.rect(64, 18, 14, 14, WALL);
    this.rect(80, 18, 8, 14, WALL);
    for (const sy of [21, 27]) {
      for (const sx of [34, 42, 50]) this.rect(sx, sy, 4, 2, CRATE);
    }

    // Bottom row: hideout and repair yard, canal with a bridge, tram stop.
    this.rect(2, 38, 12, 9, WALL);
    this.rect(16, 38, 2, 2, CRATE);
    this.rect(20, 44, 3, 2, CRATE);
    this.rect(22, 39, 2, 1, CRATE);
    this.rect(30, 38, 10, 9, WALL);
    this.rect(50, 38, 9, 9, WALL);
    this.rect(42, 36, 6, 14, WATER);
    this.rect(42, 41, 6, 2, BRIDGE);
    // Two quay stones narrow the canal to three tiles: a gap Blink can cross.
    this.rect(42, 46, 1, 2, GROUND);
    this.rect(46, 46, 2, 2, GROUND);
    this.rect(64, 38, 10, 4, WALL);
    this.rect(64, 44, 24, 2, TRACK);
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

  lineOfSight(x0, y0, x1, y1) {
    const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 4);
    for (let i = 1; i < n; i++) {
      const f = i / n;
      if (this.blocksSightPx(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f)) return false;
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
