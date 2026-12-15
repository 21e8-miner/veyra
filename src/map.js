import { TILE } from './config.js';

export const MAP_W = 90;
export const MAP_H = 51;

// DOOR: a locked door (blocks walking and sight until opened).
// VENT: a crawlspace only the player fits through; it blocks sight.
// DESK: furniture you cannot walk through but can see over.
export const T = { GROUND: 0, WALL: 1, WATER: 2, BRIDGE: 3, CRATE: 4, TRACK: 5, GATE: 6, DOOR: 7, VENT: 8, DESK: 9 };

// How high a building's hipped roof rises above its walls. The renderer uses the same rule,
// so the rooftop catwalks sit on the ridges.
export const roofRise = (b) => Math.min(2.6, Math.max(1, Math.min(b.w, b.h) * 0.28));

// The Bank of the Veil's footprint, in tiles (x1 and y1 are one past the edge).
export const BANK = { x0: 64, y0: 1, x1: 85, y1: 14 };

// Named places, in tile coordinates. Scenes read these instead of hard-coding numbers.
export const PLACES = {
  playerStart: { x: 15, y: 42 },
  sentryPost: { x: 87, y: 15, facing: Math.PI }, // faces west along Ledger Street
  watchDoor: { x: 71, y: 32 }, // the City Watch post, where reinforcements come from
  // When the alarm rings, watchmen come in from the side streets and hold these crossings
  // between the bank and the hideout. The rooftop route comes down behind the first.
  checkpoints: [
    { post: { x: 26, y: 33 }, facing: -1.3, spawn: { x: 26, y: 49 } }, // watches up the street to the north, and the market
    { post: { x: 4, y: 25 }, facing: 0, spawn: { x: 1, y: 36 } },
  ],
  bankDoor: { x: 74, y: 14 },
  serviceDoor: { x: 84, y: 7 },
  // The warden walks the back corridor and the public hall.
  wardenPatrol: [
    { x: 82, y: 7 },
    { x: 73, y: 6 },
    { x: 77, y: 10 },
    { x: 82, y: 11 },
  ],
  marketPatrol: [
    { x: 32, y: 19 },
    { x: 57, y: 19 },
    { x: 57, y: 25 },
    { x: 32, y: 25 },
  ],
};

const REGIONS = [
  { name: 'The Vault', x0: 65, x1: 70, y0: 2, y1: 4 },
  { name: 'Records Room', x0: 72, x1: 77, y0: 2, y1: 4 },
  { name: 'Security Room', x0: 79, x1: 83, y0: 2, y1: 4 },
  { name: 'Back Corridor', x0: 64, x1: 84, y0: 5, y1: 8 },
  { name: 'Side Office', x0: 65, x1: 69, y0: 9, y1: 12 },
  { name: 'Public Hall', x0: 70, x1: 83, y0: 9, y1: 13 },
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

    this.buildBank();
    this.buildRooftops();
  }

  // ---- The Bank of the Veil, inside ----
  //
  //  y2-4   VAULT (65-70) | RECORDS (72-77) | SECURITY (79-83)
  //  y5     wall, with the vault door (68), records doorway (75), security door (81)
  //  y6-7   BACK CORRIDOR, beam grid at x70-72; the vent at (64,7); the service door at (84,7)
  //  y8     wall, with the staff door (77)
  //  y9-12  SIDE OFFICE (65-69) | office door (70,11) | PUBLIC HALL (71-83)
  //  y13    wall, with the front door (74)
  //
  // Three ways in: the front door (watched by a camera), the service door (behind the yard gate),
  // and the vent from the west alley (Thread its grate off; guards cannot follow you in).
  buildBank() {
    const { GROUND, WALL, DESK, CRATE } = T;
    const set = (x, y, t) => (this.grid[y * this.w + x] = t);
    const c = (t) => (t + 0.5) * TILE; // tile centre in map pixels

    this.rect(65, 2, 19, 11, GROUND); // hollow out the building, keeping its outer walls
    this.rect(65, 5, 19, 1, WALL);
    this.rect(71, 2, 1, 3, WALL);
    this.rect(78, 2, 1, 3, WALL);
    this.rect(65, 8, 19, 1, WALL);
    this.rect(70, 9, 1, 4, WALL);
    for (const [x, y] of [[75, 5], [77, 8], [70, 11], [74, 13], [84, 7]]) set(x, y, GROUND); // open doorways
    set(73, 10, WALL); // pillars in the hall, which also give cover from its camera
    set(78, 11, WALL);

    // Furniture. Shelves block sight; desks, counters and the console do not.
    this.furniture = [
      { kind: 'desk', x: 66, y: 10, w: 2, h: 1 },
      { kind: 'shelf', x: 72, y: 2, w: 2, h: 1 },
      { kind: 'shelf', x: 76, y: 2, w: 2, h: 1 },
      { kind: 'desk', x: 74, y: 3, w: 2, h: 1 },
      { kind: 'console', x: 82, y: 2, w: 2, h: 1 },
      { kind: 'counter', x: 79, y: 9, w: 5, h: 1 },
      { kind: 'pedestal', x: 67, y: 3, w: 1, h: 1 },
    ];
    for (const f of this.furniture) this.rect(f.x, f.y, f.w, f.h, f.kind === 'shelf' ? CRATE : DESK);

    // Locked doors and what opens them.
    this.doors = {
      security: { x: 81, y: 5, needs: 'key', open: false },
      vault: { x: 68, y: 5, needs: 'code', open: false },
    };
    this.vent = { x: 64, y: 7, open: false };
    this.beams = { x0: 70, x1: 72, y0: 6, y1: 7, on: true };
    this.console = { x: 83 * TILE, y: c(2) };

    // Things to take. Walk up to them, or pull them to you with Thread.
    this.items = [
      { id: 'key', kind: 'key', x: c(66), y: c(10) },
      { id: 'ledger', kind: 'ledger', x: c(75), y: c(3) },
      { id: 'core', kind: 'core', x: c(67), y: c(3), value: 1000 },
      { id: 'purse1', kind: 'purse', x: c(65), y: c(2), value: 120 },
      { id: 'purse2', kind: 'purse', x: c(70), y: c(2), value: 120 },
      { id: 'purse3', kind: 'purse', x: c(65), y: c(4), value: 120 },
    ];
    this.threadTargets.push({ id: 'vent', kind: 'vent', x: 63.7 * TILE, y: c(7) }); // the grate, on the alley side
    for (const item of this.items) this.threadTargets.push({ id: item.id, kind: 'item', item, x: item.x, y: item.y });

    // Cameras: where they hang, the middle of their sweep, how far either side it swings, and how long a sweep takes.
    this.cameras = [
      { id: 'hall', x: 71.2 * TILE, y: 9.15 * TILE, base: 0.45, amp: 0.65, period: 9, range: 8 * TILE, halfCone: 0.42 },
      { id: 'corridor', x: 83.4 * TILE, y: 6.1 * TILE, base: Math.PI, amp: 0.4, period: 8, range: 7.5 * TILE, halfCone: 0.38 },
    ];
    this.resetBank();
  }

  // Put the bank back the way it was: everything locked, every item in place.
  resetBank() {
    for (const d of Object.values(this.doors)) this.setDoor(d, false);
    this.setVent(false);
    this.setGate(false);
    this.beams.on = true;
    for (const item of this.items) item.taken = false;
    for (const t of this.threadTargets) t.active = true;
  }

  setDoor(door, open) {
    door.open = open;
    this.grid[door.y * this.w + door.x] = open ? T.GROUND : T.DOOR;
  }

  setVent(open) {
    this.vent.open = open;
    this.grid[this.vent.y * this.w + this.vent.x] = open ? T.VENT : T.WALL;
    const target = this.threadTargets.find((t) => t.id === 'vent');
    if (target) target.active = !open;
  }

  // ---- Rooftops ----
  //
  // A second layer above the streets: plank catwalks along the ridges, plank bridges between
  // buildings, and two gaps you can only cross with Blink. Ladders join it to the street.
  // Guards cannot climb; they gather at the foot of the nearest ladder instead.
  //
  //   alley ladder (60,7) ─ arcade catwalk ─ [Blink gap x43-45] ─ clock arcade ─ plank ─ tenement
  //   tenement ─ [Blink gap over the street, y15-17] ─ shop roof ─ plank over Coil Lane ─ shop roof
  //   ─ fire escape down at (20,32), five tiles from the hideout
  buildRooftops() {
    this.roof = new Float32Array(this.w * this.h); // catwalk height per tile; 0 = no catwalk
    const height = (kind) => {
      const b = this.buildings.find((x) => x.kind === kind);
      return b.height + roofRise(b) + 0.12;
    };
    const walk = (kind, rects) => {
      const h = height(kind);
      for (const [x, y, w, d] of rects) {
        for (let ty = y; ty < y + d; ty++) for (let tx = x; tx < x + w; tx++) this.roof[ty * this.w + tx] = h;
      }
    };
    // A plank bridge whose height runs evenly from one roof to the other.
    const bridge = (tiles, from, to) => {
      const a = height(from);
      const b = height(to);
      tiles.forEach(([tx, ty], i) => {
        this.roof[ty * this.w + tx] = a + ((b - a) * (i + 1)) / (tiles.length + 1);
      });
    };
    walk('arcade', [[46, 6, 14, 2], [52, 8, 1, 4]]); // x46 sticks out over the gap as a ledge
    walk('arcadeTower', [[30, 6, 13, 2]]);
    bridge([[29, 7], [28, 7], [27, 7], [26, 7]], 'arcadeTower', 'tenementB');
    walk('tenementB', [[15, 7, 11, 1], [20, 8, 2, 7], [16, 13, 4, 1]]); // row 14 at x20-21 is a ledge over the street
    walk('shopA', [[20, 18, 2, 6]]);
    bridge([[20, 24], [20, 25]], 'shopA', 'shopB');
    bridge([[21, 24], [21, 25]], 'shopA', 'shopB');
    walk('shopB', [[20, 26, 2, 6]]);
    this.bridges = [[26, 7], [27, 7], [28, 7], [29, 7], [20, 24], [20, 25], [21, 24], [21, 25]];

    this.ladders = [
      { id: 'alley', ground: { x: 60, y: 7 }, top: { x: 59, y: 7 } },
      { id: 'arcade', ground: { x: 52, y: 12 }, top: { x: 52, y: 11 } },
      { id: 'tenement', ground: { x: 17, y: 14 }, top: { x: 17, y: 13 } },
      { id: 'fireEscape', ground: { x: 20, y: 32 }, top: { x: 20, y: 31 }, fireEscape: true },
    ];

    // Rain barrels big enough to crouch in. Stand still in one while no one is watching to hide.
    this.hideSpots = [
      [60, 2], [44, 12], [36, 16], [56, 16], [8, 15], [11, 24], [24, 25], [8, 33], [27, 33], [41, 36], [62, 33], [33, 12],
    ].filter(([x, y]) => this.tile(x, y) === T.GROUND).map(([x, y]) => ({ x, y }));
  }

  roofAt(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= this.w || ty >= this.h) return 0;
    return this.roof[ty * this.w + tx];
  }

  roofAtPx(x, y) {
    return this.roofAt(Math.floor(x / TILE), Math.floor(y / TILE));
  }

  // Like boxFree, but for the rooftop catwalks.
  roofFree(x, y, hw, hh) {
    return this.roofAtPx(x - hw, y - hh) > 0 && this.roofAtPx(x + hw, y - hh) > 0 &&
      this.roofAtPx(x - hw, y + hh) > 0 && this.roofAtPx(x + hw, y + hh) > 0;
  }

  hideSpotAt(tx, ty) {
    return this.hideSpots.find((s) => s.x === tx && s.y === ty) || null;
  }

  // Where a guard on the street should head to reach `target`. Someone on the roofs is
  // out of reach, so guards make for the foot of the ladder nearest them.
  groundGoal(target) {
    if (target.level !== 'roof') return target;
    let best = null;
    for (const l of this.ladders) {
      const g = { x: (l.ground.x + 0.5) * TILE, y: (l.ground.y + 0.5) * TILE };
      const d = Math.hypot(g.x - target.x, g.y - target.y);
      if (!best || d < best.d) best = { ...g, d, level: 'ground' };
    }
    return best;
  }

  inBank(tx, ty) {
    return tx >= BANK.x0 && tx < BANK.x1 && ty >= BANK.y0 && ty < BANK.y1;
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

  // Guards walk on these. The player can also crawl through vents.
  walkable(t, player = false) {
    return t === T.GROUND || t === T.BRIDGE || t === T.TRACK || (player && t === T.VENT);
  }

  // True when a box centred on (x, y) stands entirely on walkable tiles.
  // The box must be smaller than a tile, so checking its corners is enough.
  boxFree(x, y, hw, hh, player = false) {
    return (
      this.walkable(this.tileAtPx(x - hw, y - hh), player) &&
      this.walkable(this.tileAtPx(x + hw, y - hh), player) &&
      this.walkable(this.tileAtPx(x - hw, y + hh), player) &&
      this.walkable(this.tileAtPx(x + hw, y + hh), player)
    );
  }

  blocksSightPx(x, y) {
    const t = this.tileAtPx(x, y);
    return t === T.WALL || t === T.CRATE || t === T.DOOR || t === T.VENT;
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
  findPath(sx, sy, tx, ty, player = false) {
    if (sx === tx && sy === ty) return [];
    if (!this.walkable(this.tile(tx, ty), player)) return null;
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
        if (!this.walkable(this.tile(nx, ny), player)) continue;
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
