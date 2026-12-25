import * as THREE from 'three';
import { MAP_W, MAP_H, T, PLACES, roofRise } from '../map.js';
import { rng } from './textures.js';
import { buildVendor } from './actors.js';
import { buildBank } from './bank.js';
import { enhance } from './shading.js';

// Turns the map's tile grid and building list into a 3D district.
// One tile is one unit. x runs east, z runs south, y is up.

const STYLE = {
  tenementA: { wall: 'brick', tint: 0xffffff, roof: 0xc8d2e6 },
  tenementB: { wall: 'plaster', tint: 0xc9c2c8, roof: 0xe09a80 },
  arcadeTower: { wall: 'stone', tint: 0xd8d2c4, roof: 0x86d0b0, tower: true },
  arcade: { wall: 'stone', tint: 0xd8d2c4, roof: 0x86d0b0 },
  bank: { wall: 'stone', tint: 0xe8ecf2, roof: 0x9aa8c0, flat: true },
  shopA: { wall: 'plaster', tint: 0xe6d2b0, roof: 0xe09a80 },
  shopB: { wall: 'brick', tint: 0xffe8e0, roof: 0xc8d2e6 },
  watch: { wall: 'stone', tint: 0xb0b8c8, roof: 0xa8b6cc },
  house: { wall: 'brick', tint: 0xf0d8d0, roof: 0xe09a80 },
  hideout: { wall: 'brick', tint: 0xb8a8a0, roof: 0x86d0b0 },
  warehouseA: { wall: 'brick', tint: 0xd0c0b8, roof: 0xc8d2e6 },
  warehouseB: { wall: 'plaster', tint: 0xb8c0c8, roof: 0xa8b6cc },
  tramstop: { wall: 'stone', tint: 0xc8ccd4, roof: 0x86d0b0, flat: true },
};

const SIGNS = {
  shopA: "BRACK'S CURIOS",
  shopB: 'COIL LANE PAWN',
  arcade: 'CLOCK ARCADE',
  arcadeTower: 'THE ARCADE',
  watch: 'CITY WATCH',
  tramstop: 'BRASSMARKET',
  warehouseA: 'CANAL STORES',
};

const WARM = new THREE.Color(1.7, 1.02, 0.4); // brighter than white, so bloom makes it glow
const TEAL = new THREE.Color(0.35, 2.6, 2.2);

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

function planeUV(w, d, scale) {
  const g = new THREE.PlaneGeometry(w, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w) / scale, (uv.getY(i) * d) / scale);
  g.rotateX(-Math.PI / 2);
  return g;
}

// A hipped roof: four slopes meeting at a ridge along the longer side.
function hipRoof(w, d, rise, overhang, scale) {
  let turned = false;
  if (d > w) {
    [w, d] = [d, w];
    turned = true;
  }
  const hx = w / 2 + overhang;
  const hz = d / 2 + overhang;
  const inset = Math.min(hz, w * 0.3);
  const rx = hx - inset;
  const A = [-hx, 0, -hz], B = [hx, 0, -hz], C = [hx, 0, hz], D = [-hx, 0, hz];
  const R1 = [-rx, rise, 0], R2 = [rx, rise, 0];
  const slope = Math.hypot(hz, rise) / scale;
  const hip = Math.hypot(inset, rise) / scale;
  const pos = [];
  const uv = [];
  const tri = (p, q, r, a, b, c) => {
    pos.push(...p, ...q, ...r);
    uv.push(...a, ...b, ...c);
  };
  const e0 = [-hx / scale, 0], e1 = [hx / scale, 0], r0 = [-rx / scale, slope], r1 = [rx / scale, slope];
  tri(D, C, R2, e0, e1, r1);
  tri(D, R2, R1, e0, r1, r0);
  tri(B, A, R1, e0, e1, r1);
  tri(B, R1, R2, e0, r1, r0);
  tri(A, D, R1, [-hz / scale, 0], [hz / scale, 0], [0, hip]);
  tri(C, B, R2, [-hz / scale, 0], [hz / scale, 0], [0, hip]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (turned) g.rotateY(Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

// `fx` holds see-through effects, kept apart so the ambient shadow pass can skip them.
export function buildCity(scene, map, tex, fx) {
  const r = rng(7);
  const lamps = []; // where every lantern hangs; the view lights the nearest few
  const buildings = []; // kept so the view can fade any that hide the player
  const animated = [];
  const threadMeshes = {}; // objects Thread can pull, by the id the map gives them

  const shadowed = (mesh, cast = true) => {
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    return mesh;
  };

  // ---- Shared materials ----
  const mirrorSurfaces = []; // meshes that show reflections, for the mirror pass
  const groundMat = new THREE.MeshStandardMaterial({
    map: tex.cobbles.map,
    normalMap: tex.cobbles.normalMap, roughnessMap: tex.cobbles.roughnessMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.6, // damp all over; the puddles in the shader are mirror-smooth
    metalness: 0.05,
  });
  enhance(groundMat, { noise: 0.55, wet: 0.49, mirror: { strength: 1, dry: 0.22, ripple: 0.05 } });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: tex.stone.map, normalMap: tex.stone.normalMap, roughnessMap: tex.stone.roughnessMap, roughness: 0.8, color: 0xa8b0bc,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    map: tex.wood.map, normalMap: tex.wood.normalMap, roughnessMap: tex.wood.roughnessMap, roughness: 0.75, color: 0xd8c8b8,
  });
  enhance(stoneMat, { noise: 0.5, grime: 0.3 });
  enhance(woodMat, { noise: 0.45 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.45, metalness: 0.85 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd9a441, roughness: 0.35, metalness: 0.9 });
  enhance(ironMat, { noise: 0.5 });
  enhance(brassMat, { noise: 0.4 });
  const warmGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 1.8, 0.7) });
  const tealGlow = new THREE.MeshBasicMaterial({ color: TEAL });

  // ---- Ground: one quad per walkable tile, so the canal is a real hole ----
  {
    const pos = [];
    const uv = [];
    const S = 2.6;
    for (let z = 0; z < MAP_H; z++) {
      for (let x = 0; x < MAP_W; x++) {
        const t = map.tile(x, z);
        if (t === T.WATER || t === T.BRIDGE) continue;
        pos.push(x, 0, z, x, 0, z + 1, x + 1, 0, z + 1, x, 0, z, x + 1, 0, z + 1, x + 1, 0, z);
        uv.push(x / S, -z / S, x / S, -(z + 1) / S, (x + 1) / S, -(z + 1) / S, x / S, -z / S, (x + 1) / S, -(z + 1) / S, (x + 1) / S, -z / S);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const street = shadowed(new THREE.Mesh(g, groundMat), false);
    scene.add(street);
    mirrorSurfaces.push(street);

    // More street beyond the district's edge, so the city does not end at a void.
    const far = 120;
    for (const [w, d, cx, cz] of [
      [MAP_W + far * 2, far, MAP_W / 2, -far / 2],
      [MAP_W + far * 2, far, MAP_W / 2, MAP_H + far / 2],
      [far, MAP_H, -far / 2, MAP_H / 2],
      [far, MAP_H, MAP_W + far / 2, MAP_H / 2],
    ]) {
      const m = new THREE.Mesh(planeUV(w, d, S), groundMat);
      m.position.set(cx, 0, cz);
      m.receiveShadow = true;
      scene.add(m);
      mirrorSurfaces.push(m);
    }
  }

  // ---- Canal: water, quay walls, bridge ----
  let waterMat;
  {
    waterMat = new THREE.MeshStandardMaterial({
      color: 0x0a4650,
      roughness: 0.07,
      metalness: 0.55,
      normalMap: tex.ripples,
      normalScale: new THREE.Vector2(1.6, 1.6),
      emissive: 0x0a4a44, // a trace of lumen runoff glows in the water
      emissiveIntensity: 0.12,
      transparent: true,
      opacity: 0.5, // clear enough to see the light playing on the canal bed
    });
    enhance(waterMat, { mirror: { strength: 1.1, ripple: 0.09 } });
    tex.ripples.repeat.set(4, 8);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(8, 16).rotateX(-Math.PI / 2), waterMat);
    water.position.set(45, -0.5, 43);
    water.receiveShadow = true;
    scene.add(water);
    mirrorSurfaces.push(water);
    // The canal bed, where the caustics fall.
    const bedMat = new THREE.MeshStandardMaterial({
      map: tex.stone.map, normalMap: tex.stone.normalMap, roughnessMap: tex.stone.roughnessMap, color: 0x3c6a66, roughness: 0.9,
    });
    enhance(bedMat, { noise: 0.8, caustics: 0.42 });
    const bed = new THREE.Mesh(planeUV(8, 16, 4), bedMat);
    bed.position.set(45, -1.35, 43);
    bed.receiveShadow = true;
    scene.add(bed);
    animated.push((t) => tex.ripples.offset.set(t * 0.012, t * 0.035));

    const pos = [];
    const uv = [];
    const wall = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0) / 4;
      pos.push(x0, 0, z0, x1, 0, z1, x1, -1.4, z1, x0, 0, z0, x1, -1.4, z1, x0, -1.4, z0);
      uv.push(0, 0.25, len, 0.25, len, 0, 0, 0.25, len, 0, 0, 0);
    };
    for (let z = 0; z < MAP_H; z++) {
      for (let x = 0; x < MAP_W; x++) {
        if (map.tile(x, z) !== T.WATER) continue;
        const dry = (t) => t !== T.WATER && t !== T.BRIDGE;
        if (dry(map.tile(x - 1, z))) wall(x, z, x, z + 1);
        if (dry(map.tile(x + 1, z))) wall(x + 1, z + 1, x + 1, z);
        if (dry(map.tile(x, z - 1))) wall(x + 1, z, x, z);
        if (dry(map.tile(x, z + 1))) wall(x, z + 1, x + 1, z + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const quay = stoneMat.clone();
    quay.side = THREE.DoubleSide;
    enhance(quay, { noise: 0.5, caustics: 0.35 });
    scene.add(new THREE.Mesh(g, quay));

    // Bridge deck and iron railings.
    const deck = shadowed(new THREE.Mesh(boxUV(6.2, 0.16, 2, 2), woodMat));
    deck.position.set(45, -0.08, 42);
    scene.add(deck);
    for (const z of [41.04, 42.96]) {
      const rail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.07, 0.07), ironMat));
      rail.position.set(45, 0.85, z);
      scene.add(rail);
      for (let x = 42; x <= 48; x += 1) {
        const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.9, 0.08), ironMat));
        post.position.set(x === 42 ? 42.05 : x === 48 ? 47.95 : x, 0.42, z);
        scene.add(post);
      }
    }
  }

  // ---- Tram stop: rails, sleepers, poles and an overhead wire ----
  {
    for (const z of [44.55, 45.45]) {
      const rail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(24, 0.07, 0.1), ironMat), false);
      rail.position.set(76, 0.035, z);
      scene.add(rail);
    }
    const sleepers = new THREE.InstancedMesh(new THREE.BoxGeometry(0.28, 0.04, 1.6), woodMat, 24);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < 24; i++) sleepers.setMatrixAt(i, m4.makeTranslation(64.5 + i, 0.02, 45));
    sleepers.receiveShadow = true;
    scene.add(sleepers);
    const wire = new THREE.Mesh(new THREE.BoxGeometry(26, 0.03, 0.03), ironMat);
    wire.position.set(76, 4.2, 45);
    scene.add(wire);
    for (const x of [66, 76, 86]) {
      const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.4, 8), ironMat));
      pole.position.set(x, 2.2, 46.6);
      scene.add(pole);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.7), ironMat);
      arm.position.set(x, 4.25, 45.8);
      scene.add(arm);
      lamps.push(new THREE.Vector3(x, 3.4, 46.45));
    }
  }

  // ---- Low stone wall round the district, and a lumen main along the north side ----
  {
    const add = (w, h, d, x, z) => {
      const m = shadowed(new THREE.Mesh(boxUV(w, h, d, 4), stoneMat));
      m.position.set(x, h / 2, z);
      scene.add(m);
    };
    add(MAP_W, 3.2, 1, MAP_W / 2, 0.5);
    add(MAP_W, 1.2, 1, MAP_W / 2, MAP_H - 0.5);
    add(1, 1.2, MAP_H - 2, 0.5, MAP_H / 2);
    add(1, 1.2, MAP_H - 2, MAP_W - 0.5, MAP_H / 2);
    const pipe = new THREE.Mesh(new THREE.BoxGeometry(MAP_W - 2, 0.12, 0.12), tealGlow);
    pipe.position.set(MAP_W / 2, 2.4, 1.08);
    scene.add(pipe);
    for (let x = 6; x < MAP_W; x += 12) {
      const valve = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.3), brassMat);
      valve.position.set(x, 2.4, 1.15);
      scene.add(valve);
    }
  }

  // ---- The service yard gate and its lever ----
  const gate = new THREE.Group();
  const lever = new THREE.Group();
  {
    const g = map.gate;
    gate.position.set(g.x + g.w / 2, 0, g.y + 0.5);
    const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 2.6, 6), ironMat, g.w * 4);
    const m = new THREE.Matrix4();
    for (let i = 0; i < g.w * 4; i++) bars.setMatrixAt(i, m.makeTranslation(-g.w / 2 + 0.125 + i * 0.25, 1.3, 0));
    bars.castShadow = true;
    gate.add(bars);
    for (const y of [0.25, 1.4, 2.55]) {
      const rail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(g.w, 0.09, 0.09), ironMat));
      rail.position.y = y;
      gate.add(rail);
    }
    scene.add(gate);
    const post = shadowed(new THREE.Mesh(boxUV(0.5, 3, 0.7, 4), stoneMat));
    post.position.set(g.x + g.w - 0.25 + 0.5, 1.5, g.y + 0.5);
    scene.add(post);

    const t = map.threadTargets.find((x) => x.kind === 'lever');
    const lx = t.x / 16;
    const lz = t.y / 16;
    const stand = shadowed(new THREE.Mesh(boxUV(0.45, 1.3, 0.45, 4), stoneMat));
    stand.position.set(lx + 0.15, 0.65, lz);
    scene.add(stand);
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), brassMat);
    plate.position.set(lx + 0.15, 1.34, lz);
    scene.add(plate);
    lever.position.set(lx + 0.15, 1.36, lz);
    const arm = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8), ironMat));
    arm.position.y = 0.35;
    lever.add(arm);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), tealGlow);
    knob.position.y = 0.72;
    lever.add(knob);
    lever.rotation.z = 0.7;
    scene.add(lever);
    threadMeshes.lever = lever;
  }

  // ---- Buildings ----
  const windowGeo = new THREE.BoxGeometry(0.55, 0.85, 0.1);
  const m4 = new THREE.Matrix4();
  const quat = new THREE.Quaternion();
  const one = new THREE.Vector3(1, 1, 1);
  const up = new THREE.Vector3(0, 1, 0);

  for (const b of map.buildings) {
    const style = STYLE[b.kind];
    const H = b.height;
    const group = new THREE.Group();
    const lights = []; // lights that should dim when the building fades
    group.position.set(b.x + b.w / 2, 0, b.y + b.h / 2);
    const wallTex = tex[style.wall];
    const mats = {
      wall: new THREE.MeshStandardMaterial({ map: wallTex.map, normalMap: wallTex.normalMap, roughnessMap: wallTex.roughnessMap, roughness: 0.85, color: style.tint }),
      roof: new THREE.MeshStandardMaterial({
        map: tex.shingles.map, normalMap: tex.shingles.normalMap, roughnessMap: tex.shingles.roughnessMap, roughness: 0.5, metalness: 0.1, color: style.roof,
      }),
      lit: new THREE.MeshBasicMaterial({ map: tex.windowLit }),
      dark: new THREE.MeshStandardMaterial({ map: tex.windowDark, color: 0xb4bed2, roughness: 0.12, metalness: 0.3 }),
      trim: new THREE.MeshStandardMaterial({ map: tex.wood.map, roughness: 0.7, color: 0x8a7868 }),
      glow: new THREE.MeshBasicMaterial({ color: style.flat ? TEAL : WARM }),
    };

    // Rain-streaked, dirtier near the street; the canal warehouses also catch light off the water.
    enhance(mats.wall, { noise: 0.6, grime: 0.4, ...(b.kind.startsWith('warehouse') ? { caustics: 0.12 } : {}) });
    enhance(mats.roof, { noise: 0.6 });
    enhance(mats.trim, { noise: 0.4 });

    const walls = shadowed(new THREE.Mesh(boxUV(b.w, H, b.h, 3), mats.wall));
    walls.position.y = H / 2;
    group.add(walls);

    const lit = [];
    const dark = [];
    let top = H;
    if (style.flat) {
      const slab = shadowed(new THREE.Mesh(boxUV(b.w + 0.5, 0.3, b.h + 0.5, 3), mats.roof));
      slab.position.y = H + 0.15;
      group.add(slab);
      for (const [w, d, x, z] of [
        [b.w + 0.5, 0.3, 0, b.h / 2 + 0.1], [b.w + 0.5, 0.3, 0, -b.h / 2 - 0.1],
        [0.3, b.h + 0.5, b.w / 2 + 0.1, 0], [0.3, b.h + 0.5, -b.w / 2 - 0.1, 0],
      ]) {
        const p = shadowed(new THREE.Mesh(boxUV(w, 0.7, d, 3), mats.wall));
        p.position.set(x, H + 0.6, z);
        group.add(p);
      }
      top = H + 1;
    } else {
      const rise = roofRise(b);
      const roof = shadowed(new THREE.Mesh(hipRoof(b.w, b.h, rise, 0.35, 2.5), mats.roof));
      roof.position.y = H;
      group.add(roof);
      top = H + rise;
      // Chimneys, each with a faint ember glow at the top.
      const count = 1 + Math.floor(r() * 2);
      for (let i = 0; i < count; i++) {
        const cx = (r() - 0.5) * b.w * 0.5;
        const cz = (r() - 0.5) * b.h * 0.3;
        const stack = shadowed(new THREE.Mesh(boxUV(0.55, rise + 0.9, 0.55, 3), mats.wall));
        stack.position.set(cx, H + (rise + 0.9) / 2, cz);
        group.add(stack);
        const ember = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3), mats.glow);
        ember.position.set(cx, H + rise + 0.92, cz);
        group.add(ember);
      }

      // A cap along the ridge, and dormer windows on the slopes the camera can see.
      const alongX = b.w >= b.h;
      const long = Math.max(b.w, b.h);
      const hz = Math.min(b.w, b.h) / 2 + 0.35;
      const ridgeLen = (long / 2 + 0.35 - Math.min(hz, long * 0.3)) * 2;
      const cap = shadowed(new THREE.Mesh(new THREE.BoxGeometry(alongX ? ridgeLen : 0.24, 0.14, alongX ? 0.24 : ridgeLen), mats.trim));
      cap.position.y = H + rise;
      group.add(cap);
      const dormers = Math.floor(ridgeLen / 3.2);
      for (let i = 0; i < dormers; i++) {
        const along = (i - (dormers - 1) / 2) * 3.2;
        for (const side of alongX ? [1] : [1, -1]) {
          const out = hz * 0.55 * side;
          const y = H + rise * 0.45;
          const dx = alongX ? along : out;
          const dz = alongX ? out : along;
          const box = shadowed(new THREE.Mesh(boxUV(0.95, 0.9, 0.95, 3), mats.wall));
          box.position.set(dx, y + 0.3, dz);
          group.add(box);
          const lid = shadowed(new THREE.Mesh(boxUV(1.2, 0.1, 1.2, 2.5), mats.roof));
          lid.position.set(dx, y + 0.8, dz);
          group.add(lid);
          quat.setFromAxisAngle(up, alongX ? 0 : Math.PI / 2);
          m4.compose(
            new THREE.Vector3(dx + (alongX ? 0 : side * 0.45), y + 0.36, dz + (alongX ? side * 0.45 : 0)),
            quat,
            new THREE.Vector3(0.95, 0.66, 1),
          );
          (r() < 0.6 ? lit : dark).push(m4.clone());
        }
      }
    }

    // Windows on the three faces the camera can see. About half are lit.
    const floors = [];
    for (let y = 1.45; y < H - 0.7; y += 1.5) floors.push(y);
    const place = (len, toLocal, turn) => {
      const n = Math.max(1, Math.floor((len - 1.6) / 1.7) + 1);
      floors.forEach((y, floor) => {
        for (let i = 0; i < n; i++) {
          const along = (i - (n - 1) / 2) * 1.7;
          if (turn === 0 && floor === 0 && Math.abs(along) < 1) continue; // leave room for the door
          const p = toLocal(along);
          quat.setFromAxisAngle(up, turn);
          m4.compose(new THREE.Vector3(p[0], y, p[1]), quat, one);
          (r() < 0.45 ? lit : dark).push(m4.clone());
        }
      });
    };
    place(b.w, (a) => [a, b.h / 2 + 0.02], 0);
    place(b.h, (a) => [b.w / 2 + 0.02, a], Math.PI / 2);
    place(b.h, (a) => [-b.w / 2 - 0.02, a], Math.PI / 2);
    for (const [list, mat, glowing] of [[lit, mats.lit, true], [dark, mats.dark, false]]) {
      if (!list.length) continue;
      const mesh = new THREE.InstancedMesh(windowGeo, mat, list.length);
      const c = new THREE.Color();
      list.forEach((m, i) => {
        mesh.setMatrixAt(i, m);
        if (glowing) {
          const k = 0.45 + r() * 0.75;
          mesh.setColorAt(i, c.setRGB(2.0 * k, 1.55 * k * (0.9 + r() * 0.15), 1.0 * k * (0.7 + r() * 0.5)));
        }
      });
      group.add(mesh);
    }

    // Door on the south face, with a lantern over it and one near each corner.
    const doorW = b.kind === 'bank' ? 1.7 : 0.85;
    const doorH = b.kind === 'bank' ? 2.7 : 1.6;
    const doorX = b.kind === 'bank' ? PLACES.bankDoor.x + 0.5 - group.position.x : 0;
    // The bank's doors stand open onto a dark lobby; everyone else's are shut.
    const door = new THREE.Mesh(new THREE.BoxGeometry(doorW, doorH, 0.14), b.kind === 'bank' ? (mats.doorway = new THREE.MeshBasicMaterial({ color: 0x0a0806 })) : mats.trim);
    door.position.set(doorX, doorH / 2, b.h / 2 + 0.03);
    group.add(door);
    const label = SIGNS[b.kind];
    if (label) {
      mats.sign = new THREE.MeshBasicMaterial({ map: tex.sign(label), color: 0xb8b8b8 });
      const board = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.55), mats.sign);
      board.position.set(doorX, Math.min(3.05, H - 0.45), b.h / 2 + 0.13);
      group.add(board);
    }
    const lampXs = [doorX];
    if (b.w > 9) lampXs.push(-b.w / 2 + 1.2, b.w / 2 - 1.2);
    for (const lx of lampXs) lamps.push(new THREE.Vector3(group.position.x + lx, 2.45, b.y + b.h + 0.32));
    if (b.h > 9) {
      lamps.push(new THREE.Vector3(b.x - 0.32, 2.45, b.y + b.h / 2));
      lamps.push(new THREE.Vector3(b.x + b.w + 0.32, 2.45, b.y + b.h / 2));
    }

    if (b.kind === 'bank') {
      // Pilasters, a glowing lumen band, a sign, and a glass dome lit from inside.
      for (let x = -b.w / 2 + 0.6; x <= b.w / 2 - 0.5; x += 2.84) {
        if (Math.abs(x - doorX) < 1.2) continue;
        const col = shadowed(new THREE.Mesh(boxUV(0.6, H, 0.3, 3), mats.wall));
        col.position.set(x, H / 2, b.h / 2 + 0.15);
        group.add(col);
      }
      for (const [w, d, x, z] of [
        [b.w + 0.1, 0.1, 0, b.h / 2 + 0.05], [0.1, b.h + 0.1, b.w / 2 + 0.05, 0], [0.1, b.h + 0.1, -b.w / 2 - 0.05, 0],
      ]) {
        const band = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, d), mats.glow);
        band.position.set(x, 4.6, z);
        group.add(band);
      }
      // The service door, on the side wall inside the gated yard.
      const side = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.7, 0.9), mats.doorway);
      side.position.set(b.w / 2 + 0.03, 0.85, PLACES.serviceDoor.y + 0.5 - group.position.z);
      group.add(side);
      const signMat = new THREE.MeshBasicMaterial({ map: tex.sign('BANK OF THE VEIL') });
      mats.sign = signMat;
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(8, 1), signMat);
      sign.position.set(doorX, 3.55, b.h / 2 + 0.34);
      group.add(sign);
      mats.dome = new THREE.MeshStandardMaterial({
        color: 0x1c6a66, emissive: 0x37d6c0, emissiveIntensity: 1.1, roughness: 0.15, metalness: 0.4,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(3.2, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mats.dome);
      dome.position.set(0, H + 0.3, 0);
      group.add(dome);
      mats.ring = brassMat.clone(); // its own copy, so it fades with the rest of the building
      const ring = shadowed(new THREE.Mesh(new THREE.TorusGeometry(3.25, 0.16, 8, 40).rotateX(Math.PI / 2), mats.ring));
      ring.position.set(0, H + 0.36, 0);
      group.add(ring);
      const light = new THREE.PointLight(0x37d6c0, 60, 16, 2);
      light.position.set(group.position.x, H + 4.2, group.position.z);
      scene.add(light);
      lights.push({ light, intensity: 60 });
      animated.push((t) => {
        mats.dome.emissiveIntensity = 1.1 + Math.sin(t * 1.7) * 0.18 + Math.sin(t * 7.3) * 0.05;
      });
      top = H + 3.6;
    }

    if (style.tower) {
      // The clock tower: the landmark you can see from most of the district.
      const tx = b.w / 2 - 1.5;
      const tz = b.h / 2 - 1.5;
      const TH = 10.5;
      const shaft = shadowed(new THREE.Mesh(boxUV(2.6, TH, 2.6, 3), mats.wall));
      shaft.position.set(tx, TH / 2, tz);
      group.add(shaft);
      const cap = shadowed(new THREE.Mesh(new THREE.ConeGeometry(2.3, 3, 4).rotateY(Math.PI / 4), mats.roof));
      cap.position.set(tx, TH + 1.5, tz);
      group.add(cap);
      mats.clock = new THREE.MeshBasicMaterial({ map: tex.clock, color: new THREE.Color(1.9, 1.7, 1.3) });
      for (const [dx, dz, turn] of [[0, 1.32, 0], [1.32, 0, Math.PI / 2], [-1.32, 0, -Math.PI / 2]]) {
        const face = new THREE.Mesh(new THREE.CircleGeometry(1, 32), mats.clock);
        face.position.set(tx + dx, TH - 1.5, tz + dz);
        face.rotation.y = turn;
        group.add(face);
      }
      top = TH + 3;
    }

    scene.add(group);
    buildings.push({
      kind: b.kind,
      group,
      lights,
      mats: Object.values(mats),
      box: { x0: b.x, x1: b.x + b.w, z0: b.y, z1: b.y + b.h, top },
      opacity: 1,
    });
  }

  // ---- The inside of the bank ----
  const bank = buildBank(scene, map, tex, fx, lamps, { stoneMat, woodMat, ironMat, brassMat, mirrorSurfaces });

  // ---- Market stalls, vendors, crate stacks and the tram ----
  {
    // Awning cloth lets the lantern under it glow through, and fruit is a little translucent.
    const clothMats = tex.awnings.map((map) => enhance(
      new THREE.MeshStandardMaterial({ map, roughness: 0.9, side: THREE.DoubleSide }),
      { noise: 0.35, sss: { colour: 0xffc890, strength: 0.5 } },
    ));
    const goodsGeo = new THREE.SphereGeometry(0.12, 8, 6);
    const goodsMats = [0xc94f4f, 0xd9a441, 0x527b68, 0xe16b8c].map((c) => enhance(new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 }), { noise: 0.3, sss: { colour: 0xffb080, strength: 1 } }));
    const crateMat = new THREE.MeshStandardMaterial({ map: tex.wood.map, normalMap: tex.wood.normalMap, roughnessMap: tex.wood.roughnessMap, roughness: 0.8, color: 0xc8f0d4 });
    const barrelGeo = new THREE.CylinderGeometry(0.3, 0.26, 0.8, 12);
    let stallIndex = 0;
    for (const p of map.props) {
      const cx = p.x + p.w / 2;
      const cz = p.y + p.h / 2;
      if (p.kind === 'stall') {
        // The table and awning fill three tiles; the vendor stands in the fourth, in the open.
        const side = p.side;
        const tw = p.w - 1.2;
        const tx = cx - side * 0.5;
        const table = shadowed(new THREE.Mesh(boxUV(tw, 0.95, p.h - 0.3, 2), woodMat));
        table.position.set(tx, 0.475, cz);
        scene.add(table);
        for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const h = dz < 0 ? 2.5 : 2.0;
          const post = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.1, h, 0.1), woodMat));
          post.position.set(tx + dx * (tw / 2 - 0.05), h / 2, cz + dz * (p.h / 2 - 0.1));
          scene.add(post);
        }
        const awning = shadowed(new THREE.Mesh(new THREE.BoxGeometry(tw + 0.5, 0.05, p.h + 0.7), clothMats[stallIndex % clothMats.length]));
        awning.position.set(tx, 2.27, cz);
        awning.rotation.x = Math.atan2(0.5, p.h);
        scene.add(awning);
        const goods = new THREE.InstancedMesh(goodsGeo, goodsMats[(stallIndex + 1) % goodsMats.length], 26);
        for (let i = 0; i < 26; i++) {
          goods.setMatrixAt(i, m4.makeTranslation(tx + (r() - 0.5) * (tw - 0.6), 1.04, cz + (r() - 0.5) * (p.h - 0.8)));
        }
        goods.castShadow = true;
        scene.add(goods);
        lamps.push(new THREE.Vector3(tx, 1.85, p.y + p.h + 0.12));

        const vx = cx + side * (p.w / 2 - 0.5);
        const vendor = buildVendor(r);
        vendor.group.position.set(vx, 0, cz + 0.35);
        scene.add(vendor.group);
        animated.push(vendor.animate);
        const barrel = shadowed(new THREE.Mesh(barrelGeo, woodMat));
        barrel.position.set(p.barrel.x, 0.4, p.barrel.y);
        scene.add(barrel);
        threadMeshes['barrel' + stallIndex] = barrel;
        stallIndex++;
      } else if (p.kind === 'tram') {
        buildTram(cx, cz, p.w);
      } else {
        for (let x = p.x; x < p.x + p.w; x++) {
          for (let z = p.y; z < p.y + p.h; z++) {
            const h = 1.15 + r() * 0.35;
            const crate = shadowed(new THREE.Mesh(boxUV(0.92, h, 0.92, 1.5), crateMat));
            crate.position.set(x + 0.5, h / 2, z + 0.5);
            crate.rotation.y = (r() - 0.5) * 0.12;
            scene.add(crate);
            if (r() < 0.4) {
              const small = shadowed(new THREE.Mesh(boxUV(0.6, 0.55, 0.6, 1.5), crateMat));
              small.position.set(x + 0.5, h + 0.275, z + 0.5);
              small.rotation.y = r() * 1.5;
              scene.add(small);
            }
          }
        }
      }
    }
  }

  // A lumen-powered tram: green and cream body, lit windows, a glowing cell on the roof.
  function buildTram(cx, cz, len) {
    const tram = new THREE.Group();
    tram.position.set(cx, 0, cz);
    const paint = (color, rough = 0.45, metal = 0.3) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    const add = (geo, mat, x, y, z) => {
      const m = shadowed(new THREE.Mesh(geo, mat));
      m.position.set(x, y, z);
      tram.add(m);
      return m;
    };
    const L = len - 0.5;
    add(new THREE.BoxGeometry(L - 0.6, 0.3, 1.3), ironMat, 0, 0.32, 0);
    for (const x of [-L / 2 + 1.1, L / 2 - 1.1]) {
      for (const z of [-0.5, 0.5]) add(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 14).rotateX(Math.PI / 2), ironMat, x, 0.26, z);
    }
    add(new THREE.BoxGeometry(L, 0.85, 1.7), paint(0x3f6b58), 0, 0.9, 0);
    add(new THREE.BoxGeometry(L, 0.06, 1.74), brassMat, 0, 1.34, 0);
    add(new THREE.BoxGeometry(L, 0.75, 1.66), paint(0xd8ccae, 0.6, 0.1), 0, 1.72, 0);
    add(new THREE.BoxGeometry(L + 0.3, 0.12, 1.9), paint(0x2c4a3e), 0, 2.16, 0);
    add(new THREE.CylinderGeometry(0.85, 0.85, L + 0.1, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), paint(0x35574a), 0, 2.18, 0).scale.y = 0.3;
    const glassTex = tex.windowLit.clone();
    glassTex.repeat.set(7, 1);
    glassTex.needsUpdate = true;
    const glass = new THREE.MeshBasicMaterial({ map: glassTex, color: new THREE.Color(1.5, 1.2, 0.8) });
    for (const z of [-0.84, 0.84]) {
      const row = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.9, 0.55), glass);
      row.position.set(0, 1.74, z);
      if (z < 0) row.rotation.y = Math.PI;
      tram.add(row);
    }
    const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.3, 1.2) });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 8), lampMat);
    head.position.set(-L / 2 - 0.02, 1.0, 0);
    tram.add(head);
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.2, 0.4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.5, 1.3) }));
    cell.position.set(1, 2.52, 0);
    tram.add(cell);
    add(new THREE.BoxGeometry(1.5, 0.08, 0.9), brassMat, 1, 2.36, 0);
    // Pantograph up to the overhead wire.
    add(new THREE.BoxGeometry(0.05, 1.5, 0.05), ironMat, -1.2, 3.1, 0).rotation.z = 0.45;
    add(new THREE.BoxGeometry(0.05, 1.5, 0.05), ironMat, -0.55, 3.1, 0).rotation.z = -0.45;
    add(new THREE.BoxGeometry(0.06, 0.06, 1.1), ironMat, -0.88, 3.82, 0);
    scene.add(tram);
    lamps.push(new THREE.Vector3(cx - L / 2 - 0.6, 1.4, cz + 1.2));
    animated.push((t) => {
      cell.scale.y = 1 + Math.sin(t * 3.1) * 0.08;
    });
  }

  // ---- Strings of small lanterns over the market ----
  {
    const bulbs = [];
    const cable = new THREE.LineBasicMaterial({ color: 0x06080c });
    const string = (a, b, sag, n) => {
      const at = (f) => new THREE.Vector3().lerpVectors(a, b, f).setY(a.y + (b.y - a.y) * f - sag * 4 * f * (1 - f));
      const pts = [];
      for (let i = 0; i <= 20; i++) pts.push(at(i / 20));
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), cable));
      for (let i = 1; i <= n; i++) bulbs.push(at(i / (n + 1)));
    };
    for (const sx of [34, 42, 50]) {
      for (const off of [0.4, 3.6]) {
        string(new THREE.Vector3(sx + off, 2.75, 23.1), new THREE.Vector3(sx + off, 2.75, 26.9), 0.4, 5);
      }
    }
    for (const z of [18.5, 31.5]) {
      string(new THREE.Vector3(30.1, 4.4, z), new THREE.Vector3(45, 4.6, z), 1.1, 11);
      string(new THREE.Vector3(45, 4.6, z), new THREE.Vector3(59.9, 4.4, z), 1.1, 11);
    }
    for (const z of [18.5, 31.5]) {
      const pole = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 4.6, 8), ironMat));
      pole.position.set(45, 2.3, z);
      scene.add(pole);
    }
    const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), bulbs.length);
    const tints = [new THREE.Color(3, 2, 0.8), new THREE.Color(3, 1.1, 0.7), new THREE.Color(2.6, 2.4, 1.8)];
    bulbs.forEach((p, i) => {
      mesh.setMatrixAt(i, m4.makeTranslation(p.x, p.y - 0.08, p.z));
      mesh.setColorAt(i, tints[i % tints.length]);
    });
    scene.add(mesh);
  }

  // ---- Street grates where lumen glows up from the mains below ----
  const grateSpots = [[28, 16], [45, 16], [62, 16], [28, 34], [62, 34], [45, 34], [14, 8], [79, 25], [61.5, 25], [20, 36.5]];
  {
    const mat = new THREE.MeshBasicMaterial({ map: tex.grate, color: new THREE.Color(0.9, 2.2, 2.0) });
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), mat, grateSpots.length);
    grateSpots.forEach(([x, z], i) => mesh.setMatrixAt(i, m4.makeTranslation(x, 0.016, z)));
    scene.add(mesh);
  }

  // ---- The rest of Veyra: dark towers with lit windows beyond the district ----
  {
    const mat = new THREE.MeshStandardMaterial({
      map: tex.tower.map, emissiveMap: tex.tower.emissiveMap, emissive: 0xffffff, emissiveIntensity: 1.6, roughness: 0.8,
    });
    const tower = (x, z, w, d, h) => {
      const m = new THREE.Mesh(boxUV(w, h, d, 6), mat);
      m.position.set(x, h / 2, z);
      scene.add(m);
    };
    for (let x = -14; x < MAP_W + 14; ) {
      const w = 4 + r() * 5;
      tower(x + w / 2, -4 - r() * 3, w, 5 + r() * 3, 8 + r() * 10);
      if (r() < 0.6) tower(x + w / 2, -13 - r() * 4, w + 1, 6, 14 + r() * 12);
      x += w + 0.6 + r() * 1.5;
    }
    for (let z = -2; z < MAP_H + 4; ) {
      const d = 4 + r() * 5;
      tower(-4 - r() * 2, z + d / 2, 5 + r() * 3, d, 5 + r() * 5);
      tower(MAP_W + 4 + r() * 2, z + d / 2, 5 + r() * 3, d, 5 + r() * 5);
      z += d + 0.6 + r() * 1.5;
    }
  }

  // ---- Lantern bodies. The light they cast is handled by the view. ----
  {
    const glass = new THREE.InstancedMesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), warmGlow, lamps.length);
    const caps = new THREE.InstancedMesh(new THREE.ConeGeometry(0.2, 0.14, 4), ironMat, lamps.length);
    lamps.forEach((p, i) => {
      glass.setMatrixAt(i, m4.makeTranslation(p.x, p.y, p.z));
      caps.setMatrixAt(i, m4.makeTranslation(p.x, p.y + 0.21, p.z));
    });
    scene.add(glass, caps);

    // A soft cone of lit rain and mist under every lantern.
    const shaftMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        varying float vDown;
        varying float vEdge;
        void main() {
          vDown = 0.5 - position.y;
          vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
          vec3 n = normalize(normalMatrix * mat3(instanceMatrix) * normal);
          vEdge = abs(dot(n, normalize(-view.xyz)));
          gl_Position = projectionMatrix * view;
        }`,
      fragmentShader: `
        varying float vDown;
        varying float vEdge;
        void main() {
          // clamp first: a negative number raised to a power is undefined and would blacken the screen
          float a = pow(clamp(1.0 - vDown, 0.0, 1.0), 1.6) * pow(clamp(vEdge, 0.0, 1.0), 1.5) * 0.09;
          gl_FragColor = vec4(1.0, 0.62, 0.26, a);
        }`,
    });
    const shafts = new THREE.InstancedMesh(new THREE.ConeGeometry(0.62, 1, 20, 1, true), shaftMat, lamps.length);
    lamps.forEach((p, i) => {
      shafts.setMatrixAt(i, m4.compose(new THREE.Vector3(p.x, p.y / 2, p.z), new THREE.Quaternion(), new THREE.Vector3(p.y, p.y, p.y)));
    });
    shafts.frustumCulled = false;
    fx.add(shafts);
  }

  return {
    lamps,
    buildings,
    bank,
    materials: { stoneMat, woodMat, ironMat, brassMat },
    mirrorSurfaces,
    grateSpots,
    gate,
    lever,
    threadMeshes,
    update(time) {
      for (const fn of animated) fn(time);
    },
  };
}
