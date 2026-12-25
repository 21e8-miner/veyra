import * as THREE from 'three';
import { TILE } from '../config.js';
import { T, BANK } from '../map.js';
import { CONE_RAYS } from '../guard.js';
import { enhance } from './shading.js';

// The inside of the Bank of the Veil, shown as a cutaway when the player goes in:
// marble floors, low walls, furniture, the vault, cameras, beams, the console and the loot.
// Everything here reads the game's state each frame; nothing changes the rules.

const S = 1 / TILE;
// Cutaway wall heights: low inside so you can see into every room, lowest on the side nearest
// the camera, and tall only along the back where nothing is hidden behind them.
const WALL_H = 1.3;
const BACK_H = 2.6;
const FRONT_H = 0.45;
const wallHeight = (y) => (y === BANK.y0 ? BACK_H : y === BANK.y1 - 1 ? FRONT_H : WALL_H);
const RED = new THREE.Color(3.2, 0.35, 0.3);
const TEAL = new THREE.Color(0.35, 2.6, 2.2);
const GOLD = new THREE.Color(2.6, 1.8, 0.6);

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

// Big polished tiles in two stones, with faint veins.
function marbleTexture() {
  return canvas(512, 512, (cx) => {
    let seed = 5;
    const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let y = 0; y < 2; y++) {
      for (let x = 0; x < 2; x++) {
        const light = (x + y) % 2 === 0;
        cx.fillStyle = light ? '#d9d2c3' : '#3c4552';
        cx.fillRect(x * 256, y * 256, 256, 256);
        cx.strokeStyle = light ? 'rgba(120,110,100,0.25)' : 'rgba(200,210,220,0.12)';
        for (let v = 0; v < 5; v++) {
          cx.lineWidth = 1 + r() * 2;
          cx.beginPath();
          let px = x * 256 + r() * 256;
          let py = y * 256;
          cx.moveTo(px, py);
          for (let k = 0; k < 8; k++) {
            px += (r() - 0.5) * 60;
            py += 32;
            cx.lineTo(px, py);
          }
          cx.stroke();
        }
      }
    }
    cx.strokeStyle = '#1b1f26';
    cx.lineWidth = 6;
    for (const p of [0, 256, 512]) {
      cx.beginPath();
      cx.moveTo(p, 0);
      cx.lineTo(p, 512);
      cx.moveTo(0, p);
      cx.lineTo(512, p);
      cx.stroke();
    }
  });
}

function carpetTexture() {
  return canvas(256, 256, (cx) => {
    cx.fillStyle = '#5a1c22';
    cx.fillRect(0, 0, 256, 256);
    cx.strokeStyle = '#d9a441';
    cx.lineWidth = 6;
    cx.strokeRect(10, 10, 236, 236);
    cx.lineWidth = 2;
    cx.strokeRect(22, 22, 212, 212);
    cx.fillStyle = 'rgba(217,164,65,0.35)';
    for (let i = 0; i < 4; i++) {
      cx.save();
      cx.translate(128, 128);
      cx.rotate((i * Math.PI) / 2);
      cx.beginPath();
      cx.moveTo(0, -70);
      cx.lineTo(18, -40);
      cx.lineTo(0, -10);
      cx.lineTo(-18, -40);
      cx.fill();
      cx.restore();
    }
  });
}

// Rows of brass safe-deposit drawers for the vault walls.
function drawersTexture() {
  return canvas(256, 256, (cx) => {
    cx.fillStyle = '#2a2116';
    cx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 4; x++) {
        cx.fillStyle = '#b8873a';
        cx.fillRect(x * 64 + 3, y * 32 + 3, 58, 26);
        cx.fillStyle = '#e6bd6a';
        cx.fillRect(x * 64 + 3, y * 32 + 3, 58, 3);
        cx.fillStyle = '#3a2a12';
        cx.fillRect(x * 64 + 27, y * 32 + 13, 10, 5);
      }
    }
  });
}

// A wall of small monitors showing the bank's corridors.
function monitorsTexture() {
  return canvas(512, 128, (cx) => {
    cx.fillStyle = '#0b0f16';
    cx.fillRect(0, 0, 512, 128);
    for (let i = 0; i < 6; i++) {
      const x = 8 + i * 84;
      cx.fillStyle = '#0d3b38';
      cx.fillRect(x, 12, 76, 50);
      cx.fillRect(x, 70, 76, 50);
      cx.strokeStyle = 'rgba(160,255,240,0.6)';
      cx.lineWidth = 2;
      for (const y of [12, 70]) {
        cx.strokeRect(x + 10, y + 10, 56, 30);
        cx.beginPath();
        cx.moveTo(x + 10, y + 10);
        cx.lineTo(x + 38, y + 25);
        cx.lineTo(x + 66, y + 10);
        cx.stroke();
      }
    }
  });
}

// A box whose texture repeats every `scale` units instead of stretching to fit.
function boxUV(w, h, d, scale) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let i = 0; i < 4; i++) {
      const k = f * 4 + i;
      uv.setXY(k, (uv.getX(k) * dims[f][0]) / scale, (uv.getY(k) * dims[f][1]) / scale);
    }
  }
  return g;
}

export function buildBank(scene, map, tex, fx, lamps, shared) {
  const { stoneMat, woodMat, ironMat, brassMat, mirrorSurfaces } = shared;
  const group = new THREE.Group(); // the interior; the view shows it only while the bank is see-through
  scene.add(group);
  const add = (mesh, parent = group, cast = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const m4 = new THREE.Matrix4();
  const animated = [];

  // ---- Floor and carpets ----
  const marble = marbleTexture();
  const bw = BANK.x1 - BANK.x0;
  const bd = BANK.y1 - BANK.y0;
  marble.repeat.set(bw / 2, bd / 2);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(bw, bd).rotateX(-Math.PI / 2),
    enhance(new THREE.MeshStandardMaterial({ map: marble, roughness: 0.16, metalness: 0.15, color: 0xb8b8b8 }), { noise: 0.25, mirror: { strength: 0.9, ripple: 0.02 } }),
  );
  floor.position.set(BANK.x0 + bw / 2, 0.012, BANK.y0 + bd / 2);
  add(floor, group, false);
  mirrorSurfaces.push(floor);
  const carpetMat = new THREE.MeshStandardMaterial({ map: carpetTexture(), roughness: 0.95 });
  for (const [x0, z0, x1, z1] of [[71.4, 9.4, 83.6, 12.7], [65.4, 11.2, 69.6, 12.7]]) {
    carpetMat.map.repeat.set(1, 1);
    const rug = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2), carpetMat);
    rug.position.set((x0 + x1) / 2, 0.02, (z0 + z1) / 2);
    add(rug, group, false);
  }

  // ---- Walls: low cutaway walls with dark caps, round columns where a wall stands alone ----
  const wallMat = new THREE.MeshStandardMaterial({ map: tex.stone.map, normalMap: tex.stone.normalMap, roughnessMap: tex.stone.roughnessMap, roughness: 0.8, color: 0xe2d8c6 });
  enhance(wallMat, { noise: 0.4, grime: 0.15 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x1a2029, roughness: 0.6 });
  const isWall = (x, y) => map.tile(x, y) === T.WALL;
  const walls = [];
  const columns = [];
  for (let y = BANK.y0; y < BANK.y1; y++) {
    for (let x = BANK.x0; x < BANK.x1; x++) {
      if (x === map.vent.x && y === map.vent.y) continue; // drawn below, with its crawl hole
      if (!isWall(x, y)) continue;
      const alone = !isWall(x - 1, y) && !isWall(x + 1, y) && !isWall(x, y - 1) && !isWall(x, y + 1);
      (alone ? columns : walls).push([x, y]);
    }
  }
  // One instanced mesh per height, so the stone texture is not stretched.
  const byHeight = new Map();
  for (const w of walls) {
    const h = wallHeight(w[1]);
    if (!byHeight.has(h)) byHeight.set(h, []);
    byHeight.get(h).push(w);
  }
  for (const [h, list] of byHeight) {
    const wallMesh = new THREE.InstancedMesh(boxUV(1, h, 1, 2.5), wallMat, list.length);
    const capMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.08, 1.0), capMat, list.length);
    list.forEach(([x, y], i) => {
      wallMesh.setMatrixAt(i, m4.makeTranslation(x + 0.5, h / 2, y + 0.5));
      capMesh.setMatrixAt(i, m4.makeTranslation(x + 0.5, h + 0.04, y + 0.5));
    });
    add(wallMesh);
    add(capMesh);
  }
  {
    // The vent: a wall with a low crawl hole through it.
    const v = map.vent;
    const upper = new THREE.Mesh(boxUV(1, WALL_H - 0.7, 1, 2.5), wallMat);
    upper.position.set(v.x + 0.5, 0.7 + (WALL_H - 0.7) / 2, v.y + 0.5); // the cutaway west wall, with the crawl hole beneath
    add(upper);
    const duct = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.7, 0.9), new THREE.MeshStandardMaterial({ color: 0x07090c, side: THREE.BackSide }));
    duct.position.set(v.x + 0.5, 0.35, v.y + 0.5);
    add(duct, group, false);
  }
  for (const [x, y] of columns) {
    const COL_H = 2.2;
    const col = add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, COL_H, 20), wallMat));
    col.position.set(x + 0.5, COL_H / 2, y + 0.5);
    for (const h of [0.12, COL_H - 0.12]) {
      const band = add(new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.22, 0.86), stoneMat));
      band.position.set(x + 0.5, h, y + 0.5);
    }
    const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.03, 6, 24).rotateX(Math.PI / 2), brassMat));
    ring.position.set(x + 0.5, 1.25, y + 0.5);
  }

  // ---- Vault walls lined with safe-deposit drawers ----
  {
    const mat = new THREE.MeshStandardMaterial({ map: drawersTexture(), roughness: 0.45, metalness: 0.6 });
    const panel = (w, x, z, turn, h = 1.8) => {
      const t = mat.map.clone();
      t.repeat.set(w / 1.4, 1);
      t.needsUpdate = true;
      t.repeat.set(w / 1.4, h / 1.8);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, roughness: 0.45, metalness: 0.6 }));
      m.position.set(x, h / 2 + 0.05, z);
      m.rotation.y = turn;
      add(m, group, false);
    };
    panel(6, 68, 2.02, 0);
    panel(3, 65.02, 3.5, Math.PI / 2, 1.15);
    panel(3, 70.98, 3.5, -Math.PI / 2, 1.15);
  }

  // ---- Furniture ----
  const darkWood = new THREE.MeshStandardMaterial({ map: tex.wood.map, normalMap: tex.wood.normalMap, roughnessMap: tex.wood.roughnessMap, color: 0x8a6a5a, roughness: 0.5 });
  enhance(darkWood, { noise: 0.4 });
  const paper = new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.9 });
  const consoleScreen = new THREE.MeshBasicMaterial({ color: TEAL.clone() });
  const monitorsMat = new THREE.MeshBasicMaterial({ map: monitorsTexture(), color: new THREE.Color(1.6, 1.6, 1.6) });
  let consoleLever = null;
  for (const f of map.furniture) {
    const cx = f.x + f.w / 2;
    const cz = f.y + f.h / 2;
    if (f.kind === 'desk') {
      const top = add(new THREE.Mesh(boxUV(f.w - 0.1, 0.08, f.h - 0.15, 2), darkWood));
      top.position.set(cx, 0.78, cz);
      const body = add(new THREE.Mesh(boxUV(f.w - 0.25, 0.74, f.h - 0.3, 2), woodMat));
      body.position.set(cx, 0.37, cz);
      for (let i = 0; i < 4; i++) {
        const sheet = add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.01, 0.3), paper), group, false);
        sheet.position.set(cx - f.w / 2 + 0.4 + i * 0.37, 0.83, cz + (i % 2) * 0.1 - 0.05);
        sheet.rotation.y = (i - 1.5) * 0.25;
      }
      // A green-shaded desk lamp.
      const lampX = cx + f.w / 2 - 0.3;
      const stem = add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 0.35, 8), brassMat));
      stem.position.set(lampX, 0.99, cz - 0.15);
      const shade = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.15, 0.1, 12, 1, true), enhance(new THREE.MeshStandardMaterial({ color: 0x2f6a4e, emissive: 0x1a4a30, side: THREE.DoubleSide }), { sss: { colour: 0xc0ffc0, strength: 2 } })));
      shade.position.set(lampX, 1.18, cz - 0.15);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: GOLD }));
      bulb.position.set(lampX, 1.14, cz - 0.15);
      group.add(bulb);
    } else if (f.kind === 'shelf') {
      const frame = add(new THREE.Mesh(boxUV(f.w - 0.05, 1.9, 0.5, 2), darkWood));
      frame.position.set(cx, 0.95, f.y + 0.3);
      const bookGeo = new THREE.BoxGeometry(0.07, 0.3, 0.3);
      const colours = [0x7a2a2a, 0x2a4a6a, 0x5a6a3a, 0x8a6a2a, 0x3a3a4a];
      const books = new THREE.InstancedMesh(bookGeo, new THREE.MeshStandardMaterial({ roughness: 0.8 }), 4 * 22);
      let n = 0;
      const colour = new THREE.Color();
      for (let shelf = 0; shelf < 4; shelf++) {
        for (let i = 0; i < 22; i++) {
          const h = 0.24 + ((i * 7 + shelf * 3) % 5) * 0.025;
          m4.compose(
            new THREE.Vector3(f.x + 0.12 + i * 0.082, 0.22 + shelf * 0.45 + h / 2, f.y + 0.52),
            new THREE.Quaternion(),
            new THREE.Vector3(1, h / 0.3, 1),
          );
          books.setMatrixAt(n, m4);
          books.setColorAt(n, colour.setHex(colours[(i * 3 + shelf) % colours.length]));
          n++;
        }
      }
      add(books);
    } else if (f.kind === 'counter') {
      const body = add(new THREE.Mesh(boxUV(f.w, 1.05, f.h - 0.1, 2), darkWood));
      body.position.set(cx, 0.525, cz);
      const rail = add(new THREE.Mesh(new THREE.BoxGeometry(f.w, 0.05, 0.08), brassMat));
      rail.position.set(cx, 1.08, cz + f.h / 2 - 0.08);
      const glass = new THREE.MeshStandardMaterial({ color: 0xa8c8d8, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0.2, depthWrite: false });
      for (let i = 0; i < f.w; i++) {
        const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.62), glass);
        pane.position.set(f.x + i + 0.5, 1.4, cz);
        group.add(pane);
        const bar = add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.66, 0.05), brassMat));
        bar.position.set(f.x + i, 1.4, cz);
      }
    } else if (f.kind === 'console') {
      const body = add(new THREE.Mesh(boxUV(f.w - 0.1, 0.9, 0.7, 2), ironMat));
      body.position.set(cx, 0.45, f.y + 0.4);
      const panel = add(new THREE.Mesh(new THREE.BoxGeometry(f.w - 0.2, 0.04, 0.5), ironMat));
      panel.position.set(cx, 0.95, f.y + 0.45);
      panel.rotation.x = 0.5; // tilted to face the room
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(f.w - 0.5, 0.36), consoleScreen);
      screen.position.set(cx, 0.98, f.y + 0.47);
      screen.rotation.x = -Math.PI / 2 + 0.5;
      group.add(screen);
      consoleLever = new THREE.Group();
      consoleLever.position.set(f.x + f.w - 0.25, 0.95, f.y + 0.6);
      const arm = add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 8), brassMat), consoleLever);
      arm.position.y = 0.22;
      const knob = add(new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshStandardMaterial({ color: 0xc94f4f })), consoleLever);
      knob.position.y = 0.46;
      consoleLever.rotation.x = -0.6;
      group.add(consoleLever);
      const wall = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.0), monitorsMat);
      wall.position.set(81.3, 1.4, 2.03);
      group.add(wall);
    } else if (f.kind === 'pedestal') {
      const base = add(new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.9, 16), stoneMat));
      base.position.set(cx, 0.45, cz);
      const top = add(new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.36, 0.08, 16), brassMat));
      top.position.set(cx, 0.94, cz);
    }
  }

  // ---- Locked doors ----
  const doors = {};
  {
    const d = map.doors.security;
    const slab = new THREE.Group();
    slab.position.set(d.x + 0.5, 0, d.y + 0.5);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.96, WALL_H, 0.2), ironMat), slab).position.y = WALL_H / 2;
    for (const y of [0.3, 0.75, 1.2]) add(new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.05, 0.24), brassMat), slab).position.y = y;
    const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.03, 16).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: GOLD }));
    lock.position.set(0.3, 0.75, 0.12);
    slab.add(lock);
    group.add(slab);
    doors.security = { obj: slab, base: slab.position.x };
  }
  {
    const d = map.doors.vault;
    const hinge = new THREE.Group();
    const R = 0.62;
    hinge.position.set(d.x + 0.5 - R, 0, d.y + 0.62);
    const door = new THREE.Group();
    door.position.set(R, R + 0.03, 0);
    hinge.add(door);
    add(new THREE.Mesh(new THREE.CylinderGeometry(R, R, 0.3, 40).rotateX(Math.PI / 2), ironMat), door);
    add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.05, 8, 40), brassMat), door).position.z = 0.15;
    add(new THREE.Mesh(new THREE.TorusGeometry(R * 0.6, 0.025, 6, 32), brassMat), door).position.z = 0.16;
    const wheel = new THREE.Group();
    wheel.position.z = 0.24;
    for (let i = 0; i < 3; i++) {
      const spoke = add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, R * 0.95, 8), brassMat), wheel);
      spoke.rotation.z = (i * Math.PI) / 3;
    }
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16).rotateX(Math.PI / 2), brassMat), wheel);
    door.add(wheel);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.12, 24), new THREE.MeshBasicMaterial({ color: TEAL }));
    dial.position.set(R * 0.6, R * 0.45, 0.16);
    door.add(dial);
    // A thick frame on the corridor side.
    const frame = add(new THREE.Mesh(new THREE.TorusGeometry(R + 0.05, 0.09, 8, 40), stoneMat));
    frame.position.set(d.x + 0.5, R + 0.03, d.y + 0.85);
    group.add(hinge);
    doors.vault = { obj: hinge, wheel };
  }

  // ---- The beam grid across the back corridor ----
  const beams = new THREE.Group();
  {
    const b = map.beams;
    const mat = new THREE.MeshBasicMaterial({ color: RED.clone(), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending });
    const z0 = b.y0;
    const z1 = b.y1 + 1;
    for (let x = b.x0; x <= b.x1; x++) {
      for (const h of [0.25, 0.6, 0.95]) {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, z1 - z0), mat);
        beam.position.set(x + 0.5, h, (z0 + z1) / 2);
        beams.add(beam);
      }
      for (const z of [z0 + 0.04, z1 - 0.04]) {
        const emitter = add(new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.08), ironMat), beams);
        emitter.position.set(x + 0.5, 0.6, z);
      }
    }
    const haze = new THREE.Mesh(
      new THREE.PlaneGeometry(b.x1 - b.x0 + 1, z1 - z0).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.05, 0.05), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    haze.position.set((b.x0 + b.x1 + 1) / 2, 0.03, (z0 + z1) / 2);
    beams.add(haze);
    group.add(beams);
    animated.push((t) => {
      mat.opacity = 0.75 + Math.sin(t * 31) * 0.1 + Math.sin(t * 7) * 0.1;
    });
  }

  // ---- Cameras ----
  const cameras = map.cameras.map((spec) => {
    const body = new THREE.Group();
    body.position.set(spec.x * S, 1.85, spec.y * S);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), ironMat), body);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.85, 6), ironMat), body).position.y = -0.92;
    const head = new THREE.Group();
    head.position.y = -0.1;
    body.add(head);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.22), new THREE.MeshStandardMaterial({ color: 0xd8d2c4, roughness: 0.5 })), head).position.x = 0.12;
    const lensMat = new THREE.MeshBasicMaterial({ color: RED.clone() });
    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.05, 12).rotateZ(Math.PI / 2), lensMat);
    lens.position.x = 0.35;
    head.add(lens);
    group.add(body);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CONE_RAYS + 2) * 3), 3));
    const index = [];
    for (let i = 1; i <= CONE_RAYS; i++) index.push(0, i + 1, i);
    geo.setIndex(index);
    const coneMat = new THREE.MeshBasicMaterial({ color: 0xf2cc77, transparent: true, opacity: 0.08, depthWrite: false, blending: THREE.AdditiveBlending });
    const cone = new THREE.Mesh(geo, coneMat);
    cone.frustumCulled = false;
    fx.add(cone);
    const iconMat = new THREE.SpriteMaterial({ map: tex.icons.noticing, depthTest: false, transparent: true });
    const icon = new THREE.Sprite(iconMat);
    icon.renderOrder = 10;
    fx.add(icon);
    return { body, head, lensMat, cone, coneMat, icon, iconMat };
  });

  // ---- Loot and clues ----
  const glowGold = new THREE.MeshStandardMaterial({ color: 0xd9a441, emissive: 0xd9a441, emissiveIntensity: 0.9, metalness: 0.9, roughness: 0.3 });
  const items = {};
  for (const item of map.items) {
    const g = new THREE.Group();
    const x = item.x * S;
    const z = item.y * S;
    let y = 1.0;
    if (item.kind === 'key') {
      add(new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.025, 8, 16), glowGold), g).position.x = -0.12;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.035), glowGold), g).position.x = 0.04;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.07, 0.035), glowGold), g).position.set(0.13, -0.04, 0);
    } else if (item.kind === 'ledger') {
      add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.07, 0.26), new THREE.MeshStandardMaterial({ color: 0x7a2228, roughness: 0.6 })), g);
      add(new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.055, 0.25), paper), g).position.x = 0.015;
      add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.072, 0.262), glowGold), g).position.x = -0.15;
    } else if (item.kind === 'purse') {
      y = 0.3;
      const sack = add(new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.85 })), g);
      sack.scale.y = 0.8;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0x5a3a20 })), g).position.y = 0.16;
      for (let i = 0; i < 5; i++) {
        const coin = add(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.015, 14), glowGold), g);
        coin.position.set(0.2 + (i % 2) * 0.05, -0.12 + i * 0.017, 0.1);
      }
    } else if (item.kind === 'core') {
      y = 1.45;
      const coreMat = new THREE.MeshStandardMaterial({ color: 0x1c6a66, emissive: 0x37d6c0, emissiveIntensity: 2.4, roughness: 0.1 });
      const gem = add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), coreMat), g, false);
      g.userData.gem = gem;
      for (let i = 0; i < 3; i++) {
        const ring = add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.015, 6, 32), brassMat), g);
        ring.rotation.set(i * 1.1, i * 0.7, 0);
        g.userData['ring' + i] = ring;
      }
    }
    g.position.set(x, y, z);
    g.userData.y = y;
    group.add(g);
    items[item.id] = g;
  }

  // ---- Alarm beacons: dark until the alarm sounds, then pulsing red. (The lamps turn red too;
  // the view does that, so the bank needs no extra lights of its own.) ----
  const alarmLights = [
    [74, 7],
    [77, 11],
    [67.5, 3.5],
  ].map(([x, z]) => {
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x401010 }));
    const wz = z < 5 ? 1.5 : z < 8 ? 5.5 : 8.5;
    beacon.position.set(x, wallHeight(Math.floor(wz)) + 0.08, wz);
    group.add(beacon);
    return { beacon };
  });

  // ---- Lamps inside. The view lights the nearest of these only while the player is indoors. ----
  for (const [x, z, colour] of [
    [72.5, 12.75], [78, 12.75], [82.5, 12.75], [75.5, 9.25], [67.5, 9.25],
    [66.5, 6.25], [74.5, 6.25], [80.5, 7.75], [74.5, 2.25], [80.5, 2.25, 0x60e0d0], [68, 2.25, 0x60e0d0],
  ]) {
    const p = new THREE.Vector3(x, 1.65, z);
    p.inside = true;
    if (colour) p.color = colour;
    lamps.push(p);
  }

  // ---- The vent on the outside of the west wall (always visible; it is outdoors) ----
  // An iron housing sticks out into the alley; its grate is on top, where the camera can see it.
  const grate = new THREE.Group();
  {
    const v = map.vent;
    const housing = add(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.95), ironMat), scene);
    housing.position.set(v.x - 0.25, 0.275, v.y + 0.5);
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 0.8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x020304 }));
    hole.position.set(v.x - 0.25, 0.556, v.y + 0.5);
    scene.add(hole);
    add(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.04, 0.88), ironMat), grate);
    for (let i = 0; i < 7; i++) {
      const bar = add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.05, 0.04), brassMat), grate);
      bar.position.set(0, 0.03, -0.36 + i * 0.12);
    }
    grate.position.set(v.x - 0.25, 0.58, v.y + 0.5);
    scene.add(grate);
  }

  let fall = 0;
  return {
    group,
    cameraFigures: cameras,
    update(dt, time, game) {
      const m = game.map;
      const job = game.job;
      for (const fn of animated) fn(time);
      beams.visible = m.beams.on;

      // Doors ease to where the rules say they are.
      const ease = Math.min(1, dt * 4);
      const sec = doors.security;
      sec.obj.position.x += ((m.doors.security.open ? sec.base + 0.95 : sec.base) - sec.obj.position.x) * ease;
      const vault = doors.vault;
      const swing = m.doors.vault.open ? -1.75 : 0;
      vault.obj.rotation.y += (swing - vault.obj.rotation.y) * Math.min(1, dt * 2.2);
      vault.wheel.rotation.z += m.doors.vault.open && Math.abs(vault.obj.rotation.y - swing) > 0.05 ? dt * 6 : 0;

      // The console: teal while security is on; dark red with the lever thrown once it is off.
      consoleScreen.color.lerp(job.security ? TEAL : new THREE.Color(0.5, 0.05, 0.05), Math.min(1, dt * 5));
      monitorsMat.color.lerp(job.security ? new THREE.Color(1.6, 1.6, 1.6) : new THREE.Color(0.08, 0.08, 0.08), Math.min(1, dt * 5));
      if (consoleLever) consoleLever.rotation.x += ((job.security ? -0.6 : 0.6) - consoleLever.rotation.x) * ease;

      // Cameras turn with their sweep; the cone and icon follow the camera's attention.
      game.cameras.forEach((cam, i) => {
        const f = cameras[i];
        const on = cam.enabled;
        f.head.rotation.y = -cam.facing;
        f.head.rotation.z = on ? -0.35 : -0.9; // a dead camera droops
        f.lensMat.color.copy(on ? (Math.sin(time * 6) > 0 ? RED : new THREE.Color(0.8, 0.1, 0.1)) : new THREE.Color(0.02, 0.02, 0.02));
        f.cone.visible = on;
        if (on) {
          const pts = cam.conePoints();
          const pos = f.cone.geometry.attributes.position;
          for (let k = 0; k < pts.length; k++) pos.setXYZ(k, pts[k][0] * S, 0.04, pts[k][1] * S);
          pos.needsUpdate = true;
          f.coneMat.color.set(job.alarm ? 0xff4a3a : 0xf2cc77);
          f.coneMat.opacity = cam.seeing ? 0.16 : 0.08;
        }
        f.icon.visible = on && cam.meter > 0.02;
        if (f.icon.visible) {
          const map = cam.meter >= 0.5 ? tex.icons.alert : tex.icons.noticing;
          if (f.iconMat.map !== map) {
            f.iconMat.map = map;
            f.iconMat.needsUpdate = true;
          }
          const s = 0.5 + cam.meter * 0.45;
          f.icon.scale.set(s, s, 1);
          f.icon.position.set(cam.x * S, 2.6, cam.y * S);
        }
      });

      // Items bob and turn until taken.
      for (const item of m.items) {
        const g = items[item.id];
        g.visible = !item.taken;
        if (item.taken) continue;
        g.position.y = g.userData.y + Math.sin(time * 2 + item.x) * 0.04;
        g.rotation.y = time * (item.kind === 'core' ? 0.8 : 1.2);
        if (item.kind === 'core') {
          g.userData.gem.rotation.x = time * 1.3;
          for (let i = 0; i < 3; i++) g.userData['ring' + i].rotation.z = time * (0.6 + i * 0.4);
        }
      }

      // Alarm: pulsing red lights and beacons.
      const pulse = job.alarm ? 0.5 + 0.5 * Math.sin(time * 8) : 0;
      for (const a of alarmLights) {
        a.beacon.material.color.setRGB(job.alarm ? 0.4 + pulse * 3 : 0.25, job.alarm ? 0.05 : 0.06, job.alarm ? 0.04 : 0.06);
      }

      // The vent grate falls away when Threaded.
      const open = m.vent.open;
      fall += ((open ? 1 : 0) - fall) * Math.min(1, dt * 6);
      grate.position.set(m.vent.x - 0.25 - fall * 0.75, 0.58 - fall * 0.55 + Math.sin(fall * Math.PI) * 0.4, m.vent.y + 0.5);
      grate.rotation.z = fall * 2.6;
    },
  };
}
