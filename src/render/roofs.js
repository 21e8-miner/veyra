import * as THREE from 'three';
import { TILE } from '../config.js';
import { enhance } from './shading.js';

// The rooftop layer: plank catwalks with iron railings, rope-railed bridges between buildings,
// ladders and a fire escape down the walls, and the rain barrels you can hide in.

const S = 1 / TILE;

export function buildRoofs(scene, map, tex, fx, shared, lamps) {
  const { woodMat, ironMat } = shared;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const at = (x, y) => map.roofAt(x, y);
  const isBridge = new Set(map.bridges.map(([x, y]) => x + ',' + y));

  // ---- Catwalk planks, posts down to the roof, and railings along open edges ----
  const tiles = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) if (at(x, y) > 0) tiles.push([x, y, at(x, y)]);
  const plankMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, normalMap: tex.wood.normalMap, roughnessMap: tex.wood.roughnessMap, color: 0xc0a088, roughness: 0.7 });
  enhance(plankMat, { noise: 0.6 });
  const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(1.0, 0.08, 1.0), plankMat, tiles.length);
  tiles.forEach(([x, y, h], i) => planks.setMatrixAt(i, m4.makeTranslation(x + 0.5, h - 0.04, y + 0.5)));
  planks.castShadow = planks.receiveShadow = true;
  scene.add(planks);

  // Posts at catwalk corners hold it above the slates. Bridges have none.
  const postSpots = tiles.filter(([x, y]) => !isBridge.has(x + ',' + y) && (x + y) % 2 === 0);
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.08, 1.6, 0.08), ironMat, postSpots.length);
  postSpots.forEach(([x, y, h], i) => posts.setMatrixAt(i, m4.makeTranslation(x + 0.5, h - 0.85, y + 0.5)));
  scene.add(posts);

  // Railings: a thin bar along each edge that drops into nothing, except where a ladder arrives.
  const ladderTops = new Set(map.ladders.map((l) => l.top.x + ',' + l.top.y));
  const rails = [];
  const rope = [];
  for (const [x, y, h] of tiles) {
    if (ladderTops.has(x + ',' + y)) continue;
    const list = isBridge.has(x + ',' + y) ? rope : rails;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (at(x + dx, y + dy) > 0) continue;
      // Leave the ends of a ledge open where Blink is the way across.
      if (dx !== 0 && at(x + dx * 4, y) > 0 && at(x + dx * 2, y) === 0) continue;
      if (dy !== 0 && at(x, y + dy * 4) > 0 && at(x, y + dy * 2) === 0) continue;
      list.push([x + 0.5 + dx * 0.47, h + 0.45, y + 0.5 + dy * 0.47, dx !== 0]);
    }
  }
  const railOf = (list, mat, thick) => {
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(thick, thick, 1.0), mat, list.length);
    list.forEach(([x, h, y, sideways], i) => {
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), sideways ? 0 : Math.PI / 2);
      mesh.setMatrixAt(i, m4.compose(new THREE.Vector3(x, h, y), q, one));
    });
    scene.add(mesh);
  };
  railOf(rails, ironMat, 0.05);
  railOf(rope, new THREE.MeshStandardMaterial({ color: 0x8a7050, roughness: 0.95 }), 0.035);

  // ---- Ladders and the fire escape ----
  const rungGeo = new THREE.BoxGeometry(0.5, 0.04, 0.04);
  const sideGeo = new THREE.BoxGeometry(0.05, 1, 0.05);
  for (const l of map.ladders) {
    const h = at(l.top.x, l.top.y);
    // The ladder stands against the wall between the street tile and the roof tile.
    const wx = (l.ground.x + l.top.x + 1) / 2;
    const wz = (l.ground.y + l.top.y + 1) / 2;
    const alongX = l.ground.y === l.top.y; // the wall runs north-south
    const out = alongX ? Math.sign(l.ground.x - l.top.x) : Math.sign(l.ground.y - l.top.y);
    const g = new THREE.Group();
    g.position.set(wx + (alongX ? out * 0.08 : 0), 0, wz + (alongX ? 0 : out * 0.08));
    if (alongX) g.rotation.y = Math.PI / 2;
    for (const side of [-0.25, 0.25]) {
      const rail = new THREE.Mesh(sideGeo, ironMat);
      rail.scale.y = h + 0.9;
      rail.position.set(side, (h + 0.9) / 2, 0);
      rail.castShadow = true;
      g.add(rail);
    }
    const rungs = new THREE.InstancedMesh(rungGeo, ironMat, Math.floor(h / 0.3));
    for (let i = 0; i < rungs.count; i++) rungs.setMatrixAt(i, m4.makeTranslation(0, 0.3 + i * 0.3, 0));
    g.add(rungs);
    if (l.fireEscape) {
      // Landings every couple of metres, with a railing, so it reads as a fire escape.
      for (let y = 1.8; y < h - 0.5; y += 1.8) {
        const deck = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.7), ironMat);
        deck.position.set(0, y, out * 0.35 * (alongX ? 1 : 1));
        deck.castShadow = true;
        g.add(deck);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.04), ironMat);
        rail.position.set(0, y + 0.5, out * 0.68);
        g.add(rail);
      }
    }
    scene.add(g);
  }

  // ---- Lanterns on posts along the catwalks, so the rooftops are not lit by the moon alone ----
  {
    const spots = [[52.5, 5.7], [36.5, 8.3], [27.5, 7.3], [20.2, 10.5], [21.8, 20.5], [21.8, 28.5]];
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.8, 0.7) });
    for (const [x, z] of spots) {
      const h = at(Math.floor(x), Math.floor(z)) || at(Math.floor(x), Math.floor(z) + 1) || at(Math.floor(x), Math.floor(z) - 1);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.5, 6), ironMat);
      pole.position.set(x, h + 0.75, z);
      pole.castShadow = true;
      scene.add(pole);
      const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), glow);
      lantern.position.set(x, h + 1.55, z);
      scene.add(lantern);
      const p = new THREE.Vector3(x, h + 1.55, z);
      p.roof = true;
      lamps.push(p);
    }
  }

  // ---- Rain barrels ----
  const barrelMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, normalMap: tex.wood.normalMap, roughnessMap: tex.wood.roughnessMap, color: 0x9a7a62, roughness: 0.75 });
  enhance(barrelMat, { noise: 0.5 });
  const water = new THREE.MeshStandardMaterial({ color: 0x0a1218, roughness: 0.05, metalness: 0.4 });
  const hoopMat = ironMat;
  const barrels = map.hideSpots.map((s) => {
    const g = new THREE.Group();
    g.position.set(s.x + 0.5, 0, s.y + 0.5);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.38, 1.05, 18, 1, true), barrelMat);
    body.material.side = THREE.DoubleSide;
    body.position.y = 0.525;
    body.castShadow = body.receiveShadow = true;
    g.add(body);
    for (const y of [0.18, 0.9]) {
      const hoop = new THREE.Mesh(new THREE.TorusGeometry(y > 0.5 ? 0.435 : 0.39, 0.022, 6, 24).rotateX(Math.PI / 2), hoopMat);
      hoop.position.y = y;
      g.add(hoop);
    }
    const top = new THREE.Mesh(new THREE.CircleGeometry(0.42, 18).rotateX(-Math.PI / 2), water);
    top.position.y = 0.92;
    g.add(top);
    scene.add(g);
    return { spot: s, g, top };
  });

  // A hood icon over the barrel you are near: a shape (not just a colour) that says "hide here".
  const hoodTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const cx = c.getContext('2d');
    cx.fillStyle = 'rgba(7,11,20,0.7)';
    cx.beginPath();
    cx.arc(32, 32, 28, 0, Math.PI * 2);
    cx.fill();
    cx.fillStyle = '#d8dde6';
    cx.beginPath();
    cx.moveTo(32, 10);
    cx.bezierCurveTo(50, 12, 54, 34, 50, 52);
    cx.lineTo(14, 52);
    cx.bezierCurveTo(10, 34, 14, 12, 32, 10);
    cx.fill();
    cx.fillStyle = '#111827';
    cx.beginPath();
    cx.ellipse(32, 36, 10, 12, 0, 0, Math.PI * 2);
    cx.fill();
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();
  const hood = new THREE.Sprite(new THREE.SpriteMaterial({ map: hoodTex, depthTest: false, transparent: true }));
  hood.renderOrder = 11;
  hood.scale.set(0.55, 0.55, 1);
  fx.add(hood);

  return {
    update(dt, time, game) {
      const p = game.player;
      let near = null;
      for (const b of barrels) {
        const d = Math.hypot(p.x * S - (b.spot.x + 0.5), p.y * S - (b.spot.y + 0.5));
        if (p.level === 'ground' && d < 3 && (!near || d < near.d)) near = { b, d };
        b.top.position.y = 0.92 + Math.sin(time * 3 + b.spot.x) * 0.005;
      }
      hood.visible = !!near;
      if (near) {
        hood.position.set(near.b.spot.x + 0.5, 1.55 + (p.hidden ? 0 : Math.sin(time * 3) * 0.06), near.b.spot.y + 0.5);
        hood.material.opacity = p.hidden ? 1 : Math.max(0.35, 1 - near.d / 3);
      }
    },
  };
}
