import * as THREE from 'three';
import { TILE } from '../config.js';

const S = 1 / TILE;

// Rain: a few thousand short streaks that fall, wrap round, and follow the camera.
// All the movement happens on the graphics card, so it costs almost nothing.
export class Rain {
  // `roof` is a rectangle (x0, z0, x1, z1) where no rain falls.
  constructor(scene, roof, count = 2600) {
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
    this.uniforms = { uTime: { value: 0 }, uCentre: { value: new THREE.Vector3() }, uRoof: { value: roof } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        attribute float end;
        uniform float uTime;
        uniform vec3 uCentre;
        uniform vec4 uRoof;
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
          if (p.x > uRoof.x && p.x < uRoof.z && p.z > uRoof.y && p.z < uRoof.w) vFade = 0.0;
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
      const z = (from.z || 0) + ((to.z || 0) - (from.z || 0)) * f + Math.sin(f * Math.PI) * 0.6; // arcs over gaps
      m.position.set((from.x + (to.x - from.x) * f) * S, 0.8 + z, (from.y + (to.y - from.y) * f) * S);
      this.scene.add(m);
      this.live.push({ mesh: m, mat, life: 0.25 + f * 0.3, age: 0, ghost: true });
    }
    const ringMat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0.5, 2.6, 2.3), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.position.set(to.x * S, 0.05 + (to.z || 0), to.y * S);
    this.scene.add(ring);
    this.live.push({ mesh: ring, mat: ringMat, life: 0.45, age: 0, ghost: false });

    this.flashes[0].position.set(from.x * S, 1 + (from.z || 0), from.y * S);
    this.flashes[1].position.set(to.x * S, 1 + (to.z || 0), to.y * S);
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

// Raindrops hitting the ground: small rings that appear, widen and fade.
// Each one picks a new random spot every time it restarts.
export class Splashes {
  constructor(scene, roof, count = 500) {
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
    this.uniforms = { uTime: { value: 0 }, uCentre: { value: new THREE.Vector3() }, uScale: { value: 1 }, uRoof: { value: roof } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        uniform float uTime;
        uniform vec3 uCentre;
        uniform float uScale;
        uniform vec4 uRoof;
        varying float vLife;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main() {
          const vec2 box = vec2(34.0, 26.0);
          float t = uTime * (1.6 + position.z) + position.x * 10.0;
          float turn = floor(t);
          vLife = fract(t);
          vec2 spot = vec2(hash(vec2(position.x, turn)), hash(vec2(position.y, turn + 7.0))) * box;
          vec3 p = vec3(0.0, 0.03, 0.0);
          p.x = uCentre.x + mod(spot.x - uCentre.x, box.x) - box.x * 0.5;
          p.z = uCentre.z + mod(spot.y - uCentre.z, box.y) - box.y * 0.5;
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = uScale * (0.06 + vLife * 0.22) / -view.z;
          if (p.x > uRoof.x && p.x < uRoof.z && p.z > uRoof.y && p.z < uRoof.w) gl_PointSize = 0.0;
        }`,
      fragmentShader: `
        varying float vLife;
        void main() {
          vec2 d = gl_PointCoord - 0.5;
          d.y *= 1.7; // squash the ring, since the ground is seen at an angle
          float r = length(d) * 2.0;
          float ring = smoothstep(0.55, 0.8, r) * (1.0 - smoothstep(0.8, 1.0, r));
          gl_FragColor = vec4(0.7, 0.82, 1.0, ring * (1.0 - vLife) * 0.16);
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(time, centre, pixelsPerUnit) {
    this.uniforms.uTime.value = time;
    this.uniforms.uCentre.value.copy(centre);
    this.uniforms.uScale.value = pixelsPerUnit;
  }
}

// Lumen motes: specks of teal light that drift up from the canal, the bank and the street grates.
export class Motes {
  // `roof`: while hideRoof is set, motes over this rectangle (x0, z0, x1, z1) are hidden.
  constructor(scene, sources, roof) {
    const pos = [];
    const seed = [];
    for (const s of sources) {
      for (let i = 0; i < s.count; i++) {
        pos.push(s.x + (Math.random() - 0.5) * s.w, s.y || 0, s.z + (Math.random() - 0.5) * s.d);
        seed.push(Math.random(), Math.random(), s.height || 2.5);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('seed', new THREE.Float32BufferAttribute(seed, 3));
    this.uniforms = { uTime: { value: 0 }, uScale: { value: 1 }, uRoof: { value: roof }, uHide: { value: 0 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `
        attribute vec3 seed;
        uniform vec4 uRoof;
        uniform float uHide;
        uniform float uTime;
        uniform float uScale;
        varying float vFade;
        void main() {
          float life = fract(uTime * (0.08 + seed.x * 0.1) + seed.y);
          vec3 p = position;
          p.y += life * seed.z;
          p.x += sin(uTime * 0.9 + seed.y * 40.0) * 0.25;
          p.z += cos(uTime * 0.7 + seed.x * 40.0) * 0.25;
          vFade = sin(life * 3.14159) * (0.6 + 0.4 * sin(uTime * 6.0 + seed.x * 50.0));
          vec4 view = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * view;
          gl_PointSize = uScale * (0.05 + seed.x * 0.07) / -view.z;
          if (uHide > 0.5 && p.x > uRoof.x && p.x < uRoof.z && p.z > uRoof.y && p.z < uRoof.w) gl_PointSize = 0.0;
        }`,
      fragmentShader: `
        varying float vFade;
        void main() {
          float r = length(gl_PointCoord - 0.5) * 2.0;
          float a = (1.0 - smoothstep(0.0, 1.0, r)) * vFade;
          gl_FragColor = vec4(0.35, 2.2, 1.9, a);
        }`,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    scene.add(this.points);
  }

  update(time, pixelsPerUnit, hideRoof = false) {
    this.uniforms.uTime.value = time;
    this.uniforms.uScale.value = pixelsPerUnit;
    this.uniforms.uHide.value = hideRoof ? 1 : 0;
  }
}

// Echo: rings of teal light spreading from where the sound lands, with a brief flash.
// This is the visual signal that stands in for the sound itself.
export class EchoEffect {
  constructor(scene) {
    this.scene = scene;
    this.geo = new THREE.RingGeometry(0.92, 1, 48).rotateX(-Math.PI / 2);
    this.live = [];
    this.light = new THREE.PointLight(0x37d6c0, 0, 8, 2);
    scene.add(this.light);
    this.flash = 0;
  }

  play(point) {
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0.5, 2.6, 2.3), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const ring = new THREE.Mesh(this.geo, mat);
      ring.position.set(point.x * S, 0.06, point.y * S);
      this.scene.add(ring);
      this.live.push({ ring, mat, age: -i * 0.22 });
    }
    this.light.position.set(point.x * S, 0.8, point.y * S);
    this.flash = 1;
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const e = this.live[i];
      e.age += dt;
      const f = e.age / 1.1;
      if (f >= 1) {
        this.scene.remove(e.ring);
        e.mat.dispose();
        this.live.splice(i, 1);
      } else if (f > 0) {
        e.mat.opacity = 0.9 * (1 - f);
        e.ring.scale.setScalar(0.3 + f * 4.5);
      }
    }
    this.flash = Math.max(0, this.flash - dt * 1.8);
    this.light.intensity = this.flash * 30;
  }
}

// Thread: a taut line of teal light from the caster's hand to the thing being pulled.
// While aiming, a faint version shows what Thread would grab.
export class ThreadEffect {
  constructor(scene) {
    const make = (opacity) => {
      const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      const mat = new THREE.LineBasicMaterial({
        color: new THREE.Color(0.5, 2.8, 2.4), transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
      });
      const line = new THREE.Line(geo, mat);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      return line;
    };
    this.preview = make(0.22);
    this.snap = make(1);
    this.life = 0;
  }

  set(line, from, to) {
    const p = line.geometry.attributes.position;
    p.setXYZ(0, from.x, from.y, from.z);
    p.setXYZ(1, to.x, to.y, to.z);
    p.needsUpdate = true;
    line.visible = true;
  }

  aim(from, to) {
    if (to) this.set(this.preview, from, to);
    else this.preview.visible = false;
  }

  play(from, to) {
    this.set(this.snap, from, to);
    this.life = 1;
  }

  update(dt) {
    this.life = Math.max(0, this.life - dt * 2.5);
    this.snap.visible = this.life > 0;
    this.snap.material.opacity = this.life;
  }
}
