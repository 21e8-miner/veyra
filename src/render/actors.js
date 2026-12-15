import * as THREE from 'three';
import { TILE } from '../config.js';
import { CONE_RAYS, SIGHT } from '../guard.js';

// The player and guard figures. Each is built from simple shapes and animated in code.
// Positions come from the game in map pixels and are divided by TILE here.

const S = 1 / TILE;

// Every part glows very slightly in its own colour, so figures never vanish into a dark alley.
function part(geo, color, x, y, z, opts = {}) {
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, roughness: 0.8, emissive: color, emissiveIntensity: 0.22, ...opts }));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// A leg that swings from the hip.
function leg(x, color) {
  const hip = new THREE.Group();
  hip.position.set(x, 0.52, 0);
  hip.add(part(new THREE.BoxGeometry(0.14, 0.52, 0.15), color, 0, -0.26, 0));
  return hip;
}

// Turn toward an angle by the shortest way round.
function turnToward(current, target, amount) {
  const diff = Math.atan2(Math.sin(target - current), Math.cos(target - current));
  return current + diff * Math.min(1, amount);
}

export class PlayerFigure {
  constructor(scene) {
    const g = (this.group = new THREE.Group());
    this.body = new THREE.Group();
    g.add(this.body);
    this.legs = [leg(-0.1, 0x1a2029), leg(0.1, 0x1a2029)];
    g.add(...this.legs);

    // A long flared coat, a high collar, a rust scarf with a trailing end, and a satchel
    // on one hip: the silhouette is lopsided on purpose so it reads from far above.
    this.body.add(part(new THREE.CylinderGeometry(0.17, 0.38, 0.8, 12), 0x5f7390, 0, 0.84, 0));
    this.body.add(part(new THREE.CylinderGeometry(0.22, 0.17, 0.14, 12), 0x465973, 0, 1.28, 0));
    this.body.add(part(new THREE.TorusGeometry(0.16, 0.055, 8, 16).rotateX(Math.PI / 2), 0xc94f4f, 0, 1.22, 0));
    this.scarf = part(new THREE.BoxGeometry(0.1, 0.42, 0.05), 0xc94f4f, -0.12, 1.05, -0.2);
    this.scarf.rotation.x = 0.5;
    this.body.add(this.scarf);
    this.body.add(part(new THREE.SphereGeometry(0.165, 16, 12), 0xdcb292, 0, 1.45, 0.01));
    this.body.add(part(new THREE.SphereGeometry(0.185, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6).rotateX(-0.5), 0x161b26, 0, 1.47, -0.02));
    this.body.add(part(new THREE.BoxGeometry(0.18, 0.24, 0.12), 0x985d4d, -0.3, 0.72, 0.02));
    this.body.add(part(new THREE.BoxGeometry(0.1, 0.45, 0.1), 0x5f7390, 0.25, 0.98, 0.06));

    // The casting hand: a teal spark that also lights the ground around the player.
    this.spark = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 3, 2.6) }));
    this.spark.position.set(0.27, 0.74, 0.12);
    this.body.add(this.spark);
    this.sparkLight = new THREE.PointLight(0x37d6c0, 2.2, 4.5, 2);
    this.sparkLight.position.copy(this.spark.position);
    this.body.add(this.sparkLight);

    g.scale.setScalar(1.25);
    scene.add(g);
    this.phase = 0;
    this.angle = 0;
  }

  update(dt, player, time) {
    const g = this.group;
    g.position.set(player.x * S, 0, player.y * S);
    this.angle = turnToward(this.angle, Math.atan2(player.face.x, player.face.y), dt * 14);
    g.rotation.y = this.angle;

    const pace = player.moving ? (player.sneaking ? 6 : 11) : 0;
    this.phase += dt * pace;
    const swing = player.moving ? Math.sin(this.phase) * (player.sneaking ? 0.35 : 0.7) : 0;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    const crouch = player.sneaking ? 0.86 : 1;
    this.body.scale.y += (crouch - this.body.scale.y) * Math.min(1, dt * 12);
    this.body.position.y = player.moving ? Math.abs(Math.sin(this.phase)) * 0.035 : Math.sin(time * 2) * 0.008;
    this.body.rotation.x = player.moving ? (player.sneaking ? 0.22 : 0.12) : 0;
    this.scarf.rotation.x = 0.5 + (player.moving ? 0.5 + Math.sin(this.phase * 0.7) * 0.15 : Math.sin(time * 1.5) * 0.06);

    const ready = player.charges > 0;
    this.spark.visible = ready;
    this.sparkLight.intensity = ready ? 2.2 + Math.sin(time * 9) * 0.35 : 0;
  }
}

export class GuardFigure {
  constructor(scene, icons) {
    const g = (this.group = new THREE.Group());
    this.body = new THREE.Group();
    g.add(this.body);
    this.legs = [leg(-0.12, 0x14181f), leg(0.12, 0x14181f)];
    g.add(...this.legs);

    // Broad coat, square shoulders, flat cap, and a lantern held out in front.
    this.body.add(part(new THREE.CylinderGeometry(0.24, 0.42, 0.82, 12), 0x7d3d36, 0, 0.86, 0));
    this.body.add(part(new THREE.BoxGeometry(0.66, 0.16, 0.32), 0x6a322d, 0, 1.24, 0));
    this.body.add(part(new THREE.CylinderGeometry(0.25, 0.25, 0.07, 12), 0xd9a441, 0, 0.78, 0, { metalness: 0.8, roughness: 0.4 }));
    this.body.add(part(new THREE.SphereGeometry(0.17, 16, 12), 0xcfa283, 0, 1.47, 0));
    this.body.add(part(new THREE.CylinderGeometry(0.19, 0.2, 0.12, 14), 0x18202e, 0, 1.63, 0));
    this.body.add(part(new THREE.CylinderGeometry(0.27, 0.27, 0.025, 14), 0x18202e, 0, 1.58, 0.07));
    this.body.add(part(new THREE.BoxGeometry(0.11, 0.11, 0.5), 0x7d3d36, 0.3, 1.02, 0.22));
    this.lanternMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.1, 0.9) });
    this.lantern = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.2, 0.14), this.lanternMat);
    this.lantern.position.set(0.3, 0.86, 0.5);
    this.body.add(this.lantern);
    g.scale.setScalar(1.25);
    scene.add(g);

    // The lantern beam is the guard's sight: what it lights, the guard can see.
    // It casts real shadows, so anything behind a stall or wall is visibly dark and safe.
    this.beam = new THREE.SpotLight(0xffc46a, 90, SIGHT.range * S + 0.6, SIGHT.halfCone, 0.35, 1.4);
    this.beam.castShadow = true;
    this.beam.shadow.mapSize.set(1024, 1024);
    this.beam.shadow.camera.near = 0.25;
    this.beam.shadow.camera.far = 9;
    this.beam.shadow.bias = -0.002;
    scene.add(this.beam, this.beam.target);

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
    scene.add(this.cone);

    this.icons = icons;
    this.iconMat = new THREE.SpriteMaterial({ map: icons.noticing, depthTest: false, transparent: true });
    this.icon = new THREE.Sprite(this.iconMat);
    this.icon.renderOrder = 10;
    scene.add(this.icon);

    this.phase = 0;
    this.last = null;
    this.warm = new THREE.Color(0xffc46a);
    this.red = new THREE.Color(0xff4a3a);
  }

  update(dt, guard, time) {
    const g = this.group;
    const x = guard.x * S;
    const z = guard.y * S;
    const moved = this.last ? Math.hypot(x - this.last.x, z - this.last.z) : 0;
    this.last = { x, z };
    g.position.set(x, 0, z);
    const dirX = Math.cos(guard.facing);
    const dirZ = Math.sin(guard.facing);
    g.rotation.y = Math.atan2(dirX, dirZ);

    const walking = moved > 0.0005;
    this.phase += moved * 7;
    const swing = walking ? Math.sin(this.phase) * 0.6 : 0;
    this.legs[0].rotation.x = swing;
    this.legs[1].rotation.x = -swing;
    this.body.position.y = walking ? Math.abs(Math.sin(this.phase)) * 0.03 : 0;

    const pursuing = guard.state === 'pursue';
    const colour = pursuing ? this.red : this.warm;
    this.beam.color.lerp(colour, Math.min(1, dt * 8));
    this.beam.intensity = pursuing ? 130 : 90 + Math.sin(time * 11) * 4;
    this.beam.position.set(x + dirX * 0.55, 1.25, z + dirZ * 0.55);
    this.beam.target.position.set(x + dirX * 5, 0.25, z + dirZ * 5);
    this.lanternMat.color.setRGB(pursuing ? 3.2 : 3, pursuing ? 0.7 : 2.1, pursuing ? 0.5 : 0.9);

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
      this.icon.position.set(x, 2.7, z);
    }
  }
}
