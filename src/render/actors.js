import * as THREE from 'three';
import { TILE } from '../config.js';
import { CONE_RAYS } from '../guard.js';
import { enhance } from './shading.js';

// The people in the city. Each figure is built from simple shapes and animated in code.
// Positions come from the game in map pixels and are divided by TILE here.

const S = 1 / TILE;

// A cool rim of moonlight outlines every figure, so they read against dark streets, and cloth and
// skin let a little light through. `glow` adds a faint light of their own.
function part(geo, color, x, y, z, { glow = 0.12, ...opts } = {}) {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.8, emissive: color, emissiveIntensity: glow, ...opts });
  enhance(mat, { noise: 0.35, sss: { colour: 0xffa070, strength: 0.4 }, rim: { colour: 0x86a4e8, strength: 0.22 } });
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// A coat with a real silhouette: narrow shoulders, a waist, and a flared hem.
function coatShape(width) {
  const profile = [
    [0.4, 0.34], [0.37, 0.48], [0.27, 0.78], [0.22, 0.98], [0.235, 1.12], [0.25, 1.2], [0.17, 1.3],
  ].map(([radius, y]) => new THREE.Vector2(radius * width, y));
  return new THREE.LatheGeometry(profile, 18);
}

// The shared body: legs with boots, coat, arms with hands, neck and head.
// Legs and arms hang from pivot groups so they can swing.
function buildPerson({ coat, trousers = 0x1a2029, skin = 0xdcb292, boots = 0x0e1116, width = 1 }) {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const legs = [-1, 1].map((side) => {
    const hip = new THREE.Group();
    hip.position.set(side * 0.1 * width, 0.56, 0);
    hip.add(part(new THREE.BoxGeometry(0.14, 0.46, 0.15), trousers, 0, -0.23, 0));
    hip.add(part(new THREE.BoxGeometry(0.15, 0.13, 0.26), boots, 0, -0.5, 0.04));
    group.add(hip);
    return hip;
  });

  body.add(part(coatShape(width), coat, 0, 0, 0));

  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.27 * width, 1.2, 0);
    shoulder.add(part(new THREE.BoxGeometry(0.11, 0.46, 0.12), coat, 0, -0.21, 0));
    shoulder.add(part(new THREE.SphereGeometry(0.06, 8, 6), skin, 0, -0.48, 0));
    body.add(shoulder);
    return shoulder;
  });

  body.add(part(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 8), skin, 0, 1.33, 0));
  body.add(part(new THREE.SphereGeometry(0.165, 16, 12), skin, 0, 1.48, 0.01));
  return { group, body, legs, arms };
}

// Turn toward an angle by the shortest way round.
function turnToward(current, target, amount) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * Math.min(1, amount);
}

export class PlayerFigure {
  constructor(scene) {
    const p = buildPerson({ coat: 0x5f7390 });
    Object.assign(this, p);
    const { body } = p;

    // High collar, rust scarf with a trailing end, hood, satchel and a coat tail:
    // the outline is lopsided on purpose so it reads from far above.
    body.add(part(new THREE.CylinderGeometry(0.24, 0.18, 0.13, 12, 1, true), 0x465973, 0, 1.3, 0, { side: THREE.DoubleSide }));
    body.add(part(new THREE.TorusGeometry(0.15, 0.055, 8, 16).rotateX(Math.PI / 2), 0xc94f4f, 0, 1.27, 0));
    this.scarf = new THREE.Group();
    this.scarf.position.set(-0.1, 1.27, -0.15);
    this.scarf.add(part(new THREE.BoxGeometry(0.1, 0.46, 0.04), 0xc94f4f, 0, -0.23, 0));
    body.add(this.scarf);
    body.add(part(new THREE.SphereGeometry(0.19, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateX(-0.55), 0x161b26, 0, 1.5, -0.02));
    body.add(part(new THREE.BoxGeometry(0.19, 0.24, 0.12), 0x985d4d, -0.33, 0.74, 0.02));
    body.add(part(new THREE.BoxGeometry(0.04, 0.62, 0.05), 0x3a2a22, -0.2, 1.02, 0.14).rotateZ(-0.5));
    this.tail = new THREE.Group();
    this.tail.position.set(0, 0.62, -0.3);
    this.tail.add(part(new THREE.BoxGeometry(0.46, 0.5, 0.04), 0x52647f, 0, -0.22, 0));
    body.add(this.tail);

    // The casting hand: a teal spark that also lights the ground around the player.
    this.spark = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 3, 2.6) }));
    this.spark.position.set(0, -0.56, 0);
    this.arms[1].add(this.spark);
    this.sparkLight = new THREE.PointLight(0x37d6c0, 2.2, 4.5, 2);
    this.sparkLight.position.copy(this.spark.position);
    this.arms[1].add(this.sparkLight);

    this.group.scale.setScalar(1.25);
    scene.add(this.group);
    this.phase = 0;
    this.angle = 0;
    this.run = 0; // eases between standing (0) and moving (1) so poses blend
  }

  update(dt, player, time) {
    const g = this.group;
    // Height: exact while climbing, eased otherwise so steps between roofs look like hops.
    // Hidden in a barrel, the figure sinks until only the top of the hood shows.
    this.h = player.climb ? player.z : (this.h ?? 0) + (player.z - (this.h ?? 0)) * Math.min(1, dt * 14);
    this.sink = (this.sink ?? 0) + ((player.hidden ? -1.4 : 0) - (this.sink ?? 0)) * Math.min(1, dt * 10);
    g.position.set(player.x * S, this.h + this.sink, player.y * S);
    let facing = Math.atan2(player.face.x, player.face.y);
    if (player.climb) {
      const l = player.climb.ladder; // face the wall while on a ladder
      facing = Math.atan2(l.top.x - l.ground.x, l.top.y - l.ground.y);
    }
    this.angle = turnToward(this.angle, facing, dt * 14);
    g.rotation.y = this.angle;

    this.run += ((player.moving ? 1 : 0) - this.run) * Math.min(1, dt * 12);
    this.phase += dt * (player.sneaking ? 6 : 11) * this.run;
    const reach = (player.sneaking ? 0.35 : 0.75) * this.run;
    const swing = Math.sin(this.phase) * reach;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = -swing * 0.9;
    this.arms[1].rotation.x = -0.85 + swing * 0.2; // the casting hand stays raised
    this.arms[1].rotation.z = 0.25;
    if (player.climb) {
      // Hand over hand up the rungs.
      const k = Math.sin(time * 14);
      this.arms[0].rotation.x = -2.4 + k * 0.4;
      this.arms[1].rotation.x = -2.4 - k * 0.4;
      this.legs[0].rotation.x = -0.6 + k * 0.5;
      this.legs[1].rotation.x = -0.6 - k * 0.5;
    }

    const crouch = player.sneaking ? 0.86 : 1;
    this.body.scale.y += (crouch - this.body.scale.y) * Math.min(1, dt * 12);
    this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.04 * this.run + Math.sin(time * 2) * 0.008;
    this.body.rotation.x = (player.sneaking ? 0.24 : 0.13) * this.run;
    this.scarf.rotation.x = -0.25 - this.run * 0.9 + Math.sin(time * 5 + this.phase) * 0.12 * (0.3 + this.run);
    this.tail.rotation.x = -0.1 - this.run * 0.55 + Math.sin(this.phase * 2) * 0.08 * this.run;

    const ready = player.charges > 0;
    this.spark.visible = ready;
    this.spark.scale.setScalar(1 + Math.sin(time * 9) * 0.15);
    this.sparkLight.intensity = ready ? 2.2 + Math.sin(time * 9) * 0.35 : 0;
  }
}

export class GuardFigure {
  // `overlay` is where see-through helpers go, so the ambient shadow pass can skip them.
  // `guard` is the rules object; its kind picks the look: a watchman or a bank warden.
  constructor(scene, icons, overlay, guard) {
    const warden = guard.kind === 'warden';
    const coat = warden ? 0x2e3d52 : 0x7d3d36;
    const p = buildPerson({ coat, trousers: 0x14181f, skin: warden ? 0xb88a6a : 0xcfa283, width: warden ? 1.05 : 1.14 });
    Object.assign(this, p);
    const { body } = p;
    this.guard = guard;

    // Square shoulders with brass epaulettes, a brass-buckled belt, a hat, baton, lamp.
    body.add(part(new THREE.BoxGeometry(0.7, 0.13, 0.32), warden ? 0x243246 : 0x6a322d, 0, 1.24, 0));
    for (const side of [-1, 1]) {
      body.add(part(new THREE.BoxGeometry(0.16, 0.05, 0.3), 0xd9a441, side * 0.3, 1.32, 0, { metalness: 0.8, roughness: 0.35 }));
    }
    body.add(part(new THREE.CylinderGeometry(0.265, 0.275, 0.07, 14), 0x1a1410, 0, 0.98, 0));
    body.add(part(new THREE.BoxGeometry(0.1, 0.09, 0.04), 0xd9a441, 0, 0.98, 0.27, { metalness: 0.8, roughness: 0.35 }));
    if (warden) {
      // A tall narrow helmet with a brass crest, and a baton tipped with lumen.
      body.add(part(new THREE.CylinderGeometry(0.15, 0.19, 0.42, 14), 0x1a2230, 0, 1.78, 0, { metalness: 0.5, roughness: 0.4 }));
      body.add(part(new THREE.BoxGeometry(0.04, 0.16, 0.36), 0xd9a441, 0, 2.02, 0, { metalness: 0.8, roughness: 0.35 }));
      body.add(part(new THREE.BoxGeometry(0.06, 0.3, 0.05), 0x37d6c0, 0, 0.95, 0.28, { emissiveIntensity: 0.8 }));
      body.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 8), 0x0e0e10, -0.32, 0.72, -0.05).rotateX(0.3));
      body.add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 2.6, 2.2) })).translateX(-0.32).translateY(0.46).translateZ(-0.13));
    } else {
      body.add(part(new THREE.CylinderGeometry(0.19, 0.2, 0.12, 14), 0x18202e, 0, 1.66, 0));
      body.add(part(new THREE.CylinderGeometry(0.28, 0.28, 0.025, 14), 0x18202e, 0, 1.61, 0.08));
      body.add(part(new THREE.BoxGeometry(0.08, 0.05, 0.02), 0xd9a441, 0, 1.67, 0.2, { metalness: 0.8, roughness: 0.35 }));
      body.add(part(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), 0x0e0e10, -0.3, 0.72, -0.05).rotateX(0.3));
    }

    // The lantern hangs from the outstretched right hand and stays upright as the arm moves.
    this.lanternHolder = new THREE.Group();
    this.lanternHolder.position.set(0, -0.5, 0);
    this.arms[1].add(this.lanternHolder);
    // A watchman carries an oil lantern (warm); a warden a lumen lamp (cold white).
    this.lampColour = warden ? new THREE.Color(2.2, 2.6, 3.0) : new THREE.Color(3, 2.1, 0.9);
    this.lanternMat = new THREE.MeshBasicMaterial({ color: this.lampColour.clone() });
    this.lanternHolder.add(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.2, 0.15), this.lanternMat).translateY(-0.2));
    this.lanternHolder.add(part(new THREE.ConeGeometry(0.14, 0.09, 4), 0x1a1410, 0, -0.06, 0));
    this.lanternHolder.add(part(new THREE.BoxGeometry(0.18, 0.03, 0.18), 0x1a1410, 0, -0.31, 0));

    this.group.scale.setScalar(1.25);
    scene.add(this.group);

    // The lantern beam is the guard's sight: what it lights, the guard can see.
    // It casts real shadows, so anything behind a stall or wall is visibly dark and safe.
    // Real shadow-casting lights are the costliest thing in the scene, so figures only describe
    // the beam they want; the view lends its few real lights to the guards nearest the player.
    this.beam = {
      on: false,
      color: new THREE.Color(warden ? 0xdce8ff : 0xffc46a),
      intensity: 0,
      range: guard.range * S + 0.6,
      angle: guard.halfCone,
      position: new THREE.Vector3(),
      target: new THREE.Vector3(),
    };

    // A faint outline of the exact sight area on the ground, for readability.
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((CONE_RAYS + 2) * 3), 3));
    const index = [];
    for (let i = 1; i <= CONE_RAYS; i++) index.push(0, i + 1, i);
    geo.setIndex(index);
    this.coneMat = new THREE.MeshBasicMaterial({
      color: 0xf2cc77, transparent: true, opacity: 0.05, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.cone = new THREE.Mesh(geo, this.coneMat);
    this.cone.frustumCulled = false;
    overlay.add(this.cone);

    this.icons = icons;
    this.iconMat = new THREE.SpriteMaterial({ map: icons.noticing, depthTest: false, transparent: true });
    this.icon = new THREE.Sprite(this.iconMat);
    this.icon.renderOrder = 10;
    overlay.add(this.icon);

    this.phase = 0;
    this.last = null;
    this.walk = 0;
    this.fall = 0; // eases to 1 while the guard is stunned and doubled over
    this.warm = new THREE.Color(warden ? 0xdce8ff : 0xffc46a);
    this.red = new THREE.Color(0xff4a3a);
  }

  update(dt, guard, time) {
    const g = this.group;
    // A reserve guard still inside the watch post is not drawn and casts no light.
    const on = guard.active;
    g.visible = on;
    this.cone.visible = on;
    if (!on) {
      this.icon.visible = false;
      this.beam.on = false;
      this.beam.intensity = 0;
      this.last = null;
      return;
    }
    const x = guard.x * S;
    const z = guard.y * S;
    const moved = this.last ? Math.hypot(x - this.last.x, z - this.last.z) : 0;
    this.last = { x, z };
    g.position.set(x, 0, z);
    const dirX = Math.cos(guard.facing);
    const dirZ = Math.sin(guard.facing);
    g.rotation.y = Math.atan2(dirX, dirZ);

    this.walk += ((moved > 0.0005 ? 1 : 0) - this.walk) * Math.min(1, dt * 10);
    this.phase += moved * 6;
    const swing = Math.sin(this.phase) * 0.6 * this.walk;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.arms[0].rotation.x = -swing * 0.8;
    const lift = -1.15 + Math.sin(this.phase * 2) * 0.04 * this.walk;
    this.arms[1].rotation.x = lift;
    this.lanternHolder.rotation.x = -lift + Math.sin(this.phase) * 0.12 * this.walk;
    this.body.position.y = Math.abs(Math.sin(this.phase)) * 0.035 * this.walk;
    const stunned = guard.state === 'stunned';
    this.fall += ((stunned ? 1 : 0) - this.fall) * Math.min(1, dt * 9);
    this.body.rotation.x = this.fall * 1.1;
    this.body.rotation.z = Math.sin(time * 14) * 0.06 * this.fall;

    const pursuing = guard.state === 'pursue';
    const colour = pursuing ? this.red : this.warm;
    this.beam.on = true;
    this.beam.color.lerp(colour, Math.min(1, dt * 8));
    this.beam.intensity = (pursuing ? 130 : 90 + Math.sin(time * 11) * 4) * (1 - this.fall);
    this.beam.position.set(x + dirX * 0.75, 1.2, z + dirZ * 0.75);
    this.beam.target.set(x + dirX * 5, 0.25, z + dirZ * 5);
    if (pursuing) this.lanternMat.color.setRGB(3.2, 0.7, 0.5);
    else this.lanternMat.color.copy(this.lampColour);

    const pts = guard.conePoints();
    const pos = this.cone.geometry.attributes.position;
    for (let i = 0; i < pts.length; i++) pos.setXYZ(i, pts[i][0] * S, 0.03, pts[i][1] * S);
    pos.needsUpdate = true;
    this.coneMat.color.copy(colour);
    this.coneMat.opacity = pursuing ? 0.12 : 0.05;

    // Awareness icon: hidden when calm, then hollow eye, filled eye, red diamond.
    const calm = guard.state === 'patrol' && guard.meter <= 0.02;
    this.icon.visible = !calm;
    if (!calm) {
      const alert = guard.meter >= 0.5 || guard.state === 'investigate' || guard.state === 'search';
      const map = pursuing ? this.icons.pursuing : alert ? this.icons.alert : this.icons.noticing;
      if (this.iconMat.map !== map) {
        this.iconMat.map = map;
        this.iconMat.needsUpdate = true;
      }
      const size = pursuing ? 1 + Math.sin(time * 12) * 0.08 : 0.55 + guard.meter * 0.45;
      this.icon.scale.set(size, size, 1);
      this.icon.position.set(x, guard.kind === 'warden' ? 3.25 : 2.95, z);
    }
  }
}

// A market vendor: muted coat, an apron, and one of a few hats. `r` is a random number source.
// Returns the figure and a function that plays its idle animation.
export function buildVendor(r) {
  const coats = [0x527b68, 0x985d4d, 0x65717a, 0x8a6a3a, 0x6b5a7a];
  const p = buildPerson({
    coat: coats[Math.floor(r() * coats.length)],
    trousers: 0x2a2620,
    skin: [0xdcb292, 0xc49a78, 0x9a6f52][Math.floor(r() * 3)],
    width: 0.95 + r() * 0.2,
  });
  p.body.add(part(new THREE.BoxGeometry(0.3, 0.55, 0.03), 0xd8d2c0, 0, 0.78, 0.3));
  const hat = Math.floor(r() * 3);
  if (hat === 0) {
    p.body.add(part(new THREE.CylinderGeometry(0.34, 0.34, 0.03, 16), 0x3a2e22, 0, 1.6, 0));
    p.body.add(part(new THREE.CylinderGeometry(0.15, 0.18, 0.14, 12), 0x3a2e22, 0, 1.67, 0));
  } else if (hat === 1) {
    p.body.add(part(new THREE.SphereGeometry(0.185, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), 0x8a3a3a, 0, 1.5, 0));
  } else {
    p.body.add(part(new THREE.SphereGeometry(0.175, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.45), 0x2a2018, 0, 1.5, -0.01));
  }
  p.group.scale.setScalar(1.2);
  const offset = r() * 10;
  p.arms[0].rotation.x = -0.5;
  const animate = (t) => {
    p.group.rotation.y = Math.sin(t * 0.4 + offset) * 0.5;
    p.body.position.y = Math.sin(t * 1.6 + offset) * 0.012;
    p.arms[1].rotation.x = -0.7 + Math.sin(t * 1.1 + offset) * 0.35;
  };
  return { group: p.group, animate };
}
