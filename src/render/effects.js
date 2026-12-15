import * as THREE from 'three';
import { TILE } from '../config.js';

const S = 1 / TILE;

// Rain: a few thousand short streaks that fall, wrap round, and follow the camera.
// All the movement happens on the graphics card, so it costs almost nothing.
export class Rain {
  constructor(scene, count = 2600) {
    const seeds = new Float32Array(count * 2 * 3);
    const ends = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      const a = Math.random(), b = Math.random(), c = Math.random();
      for (let k = 0; k < 2; k++) {
        seeds.set([a, b, c], (i * 2 + k) * 3);
        ends[i * 2 + k] = k;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    geo.setAttribute('end', new THREE.BufferAttribute(ends, 1));
    this.uniforms = { uTime: { value: 0 }, uCentre: { value: new THREE.Vector3() } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float end;
        uniform float uTime;
        uniform vec3 uCentre;
        varying float vFade;
        void main() {
          const vec3 box = vec3(44.0, 15.0, 34.0);
          vec3 p;
          p.x = uCentre.x + mod(position.x * box.x - uCentre.x, box.x) - box.x * 0.5;
          p.z = uCentre.z + mod(position.z * box.z - uCentre.z, box.z) - box.z * 0.5;
          float speed = 17.0 + position.y * 7.0;
          p.y = box.y - mod(position.y * box.y + uTime * speed, box.y) + end * 0.5;
          p.x += p.y * 0.1;
          vFade = 1.0 - end * 0.7;
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: `
        varying float vFade;
        void main() { gl_FragColor = vec4(0.62, 0.76, 0.95, 0.2 * vFade); }`,
    });
    this.lines = new THREE.LineSegments(geo, mat);
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }

  update(time, centre) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCentre.value.copy(centre);
  }
}

// Blink: a row of fading teal afterimages, a flash of light at both ends, and a ring where you land.
export class BlinkEffect {
  constructor(scene) {
    this.scene = scene;
    this.ghostGeo = new THREE.CapsuleGeometry(0.24, 0.9, 4, 10);
    this.ringGeo = new THREE.RingGeometry(0.8, 1, 40).rotateX(-Math.PI / 2);
    this.live = [];
    this.flashes = [0, 1].map(() => {
      const l = new THREE.PointLight(0x37d6c0, 0, 9, 2);
      scene.add(l);
      return l;
    });
    this.flash = 0;
  }

  play(from, to) {
    const steps = 7;
    for (let i = 0; i < steps; i++) {
      const f = i / steps;
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.3, 2.4, 2.1), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const m = new THREE.Mesh(this.ghostGeo, mat);
      m.position.set((from.x + (to.x - from.x) * f) * S, 0.8, (from.y + (to.y - from.y) * f) * S);
      this.scene.add(m);
      this.live.push({ mesh: m, mat, life: 0.25 + f * 0.3, age: 0, ghost: true });
    }
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.5, 2.6, 2.3), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(to.x * S, 0.05, to.y * S);
    this.scene.add(ring);
    this.live.push({ mesh: ring, mat: ringMat, life: 0.45, age: 0, ghost: false });

    this.flashes[0].position.set(from.x * S, 1, from.y * S);
    this.flashes[1].position.set(to.x * S, 1, to.y * S);
    this.flash = 1;
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i];
      e.age += dt;
      const f = e.age / e.life;
      if (f >= 1) {
        this.scene.remove(e.mesh);
        e.mat.dispose();
        this.live.splice(i, 1);
        continue;
      }
      if (e.ghost) {
        e.mat.opacity = 0.5 * (1 - f);
        e.mesh.scale.set(1 - f * 0.5, 1, 1 - f * 0.5);
      } else {
        e.mat.opacity = 0.8 * (1 - f);
        e.mesh.scale.setScalar(0.3 + f * 1.4);
      }
    }
    this.flash = Math.max(0, this.flash - dt * 2.6);
    this.flashes[0].intensity = this.flash * 25;
    this.flashes[1].intensity = this.flash * 45;
  }
}
