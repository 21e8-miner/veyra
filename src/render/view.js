import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TILE } from '../config.js';
import { makeTextures } from './textures.js';
import { buildCity } from './city.js';
import { PlayerFigure, GuardFigure } from './actors.js';
import { Rain, BlinkEffect } from './effects.js';

const S = 1 / TILE;
const NIGHT = 0x070b14;
const CAMERA_OFFSET = new THREE.Vector3(0, 16.5, 10.5); // high and to the south, looking down
const LAMP_LIGHTS = 8; // how many lanterns cast real light at once
const LAMP_REACH = 15;

// Final colour pass: darkens the corners and leans shadows cool and highlights warm.
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(c.rgb * vec3(0.95, 0.99, 1.07), c.rgb * vec3(1.06, 1.0, 0.92), smoothstep(0.0, 0.6, luma));
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - smoothstep(0.28, 0.95, dot(d, d) * 2.2) * 0.75;
      gl_FragColor = c;
    }`,
};

// Everything you see. It reads the game each frame and never changes it.
export class View {
  constructor(game, canvas) {
    this.game = game;
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.25;

    const scene = (this.scene = new THREE.Scene());
    scene.background = new THREE.Color(NIGHT);
    scene.fog = new THREE.FogExp2(NIGHT, 0.016);

    this.camera = new THREE.PerspectiveCamera(34, 1, 1, 200);
    this.target = new THREE.Vector3(game.player.x * S, 0, game.player.y * S);

    // Moonlight from behind the camera's left shoulder, with shadows falling away from it.
    scene.add(new THREE.HemisphereLight(0x7f8fb0, 0x14161c, 0.6));
    const moon = (this.moon = new THREE.DirectionalLight(0xc4cde0, 1.0));
    moon.castShadow = true;
    moon.shadow.mapSize.set(2048, 2048);
    Object.assign(moon.shadow.camera, { left: -30, right: 30, top: 26, bottom: -26, near: 1, far: 90 });
    moon.shadow.bias = -0.0004;
    moon.shadow.normalBias = 0.04;
    scene.add(moon, moon.target);

    const tex = makeTextures();
    this.city = buildCity(scene, game.map, tex);
    this.lampLights = [];
    for (let i = 0; i < LAMP_LIGHTS; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 11, 2);
      scene.add(l);
      this.lampLights.push(l);
    }

    this.playerFigure = new PlayerFigure(scene);
    this.guardFigure = new GuardFigure(scene, tex.icons);
    this.rain = new Rain(scene);
    this.blink = new BlinkEffect(scene);
    game.player.onBlink = (from, to) => this.blink.play(from, to);

    // The goal: a brass diamond turning above the bank door, with a ring on the ground.
    const brass = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.6) });
    this.goal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), brass);
    this.goalRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 4).rotateX(-Math.PI / 2), brass);
    this.goalRing.position.set(game.goal.x * S, 0.04, game.goal.y * S);
    scene.add(this.goal, this.goalRing);

    const size = new THREE.Vector2(1, 1);
    const targetBuffer = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, targetBuffer);
    this.composer.addPass(new RenderPass(scene, this.camera));
    this.bloom = new UnrealBloomPass(size, 0.55, 0.65, 0.9);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new ShaderPass(GRADE));
    this.composer.addPass(new OutputPass());

    this.time = 0;
    this.ray = { o: new THREE.Vector3(), d: new THREE.Vector3() };
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render(dt) {
    this.time += dt;
    const { game, time } = this;
    const px = game.player.x * S;
    const pz = game.player.y * S;

    // Camera eases after the player, leading a little in the direction they face.
    const lead = game.player.moving ? 1.4 : 0;
    const wantX = px + game.player.face.x * lead;
    const wantZ = pz + game.player.face.y * lead;
    const ease = 1 - Math.exp(-dt * 5);
    this.target.x += (wantX - this.target.x) * ease;
    this.target.z += (wantZ - this.target.z) * ease;
    this.camera.position.copy(this.target).add(CAMERA_OFFSET);
    this.camera.lookAt(this.target.x, 0.6, this.target.z - 0.8);

    // Keep the moon's shadow area centred on the view, in whole steps so shadows do not shimmer.
    const mx = Math.round(this.target.x);
    const mz = Math.round(this.target.z);
    this.moon.position.set(mx - 16, 30, mz + 18);
    this.moon.target.position.set(mx, 0, mz);

    this.playerFigure.update(dt, game.player, time);
    this.guardFigure.update(dt, game.guard, time);
    this.blink.update(dt);
    this.rain.update(time, this.target);
    this.city.update(time);
    this.updateLamps(time);
    this.fadeBuildings(dt, px, pz);

    this.goal.visible = this.goalRing.visible = !game.reachedGoal;
    this.goal.position.set(game.goal.x * S, 1.5 + Math.sin(time * 2) * 0.12, game.goal.y * S);
    this.goal.rotation.y = time * 1.5;
    this.goalRing.rotation.y = -time * 0.8;

    this.composer.render(dt);
  }

  // Real light is expensive, so only the lanterns nearest the view cast it.
  // Each one dims smoothly as it nears the cut-off, so they never pop on or off.
  updateLamps(time) {
    const lamps = this.city.lamps;
    const t = this.target;
    for (const p of lamps) p.dist = Math.hypot(p.x - t.x, p.z - (t.z - 1));
    const sorted = [...lamps].sort((a, b) => a.dist - b.dist);
    const cutoff = Math.min(LAMP_REACH, sorted[LAMP_LIGHTS] ? sorted[LAMP_LIGHTS].dist : LAMP_REACH);
    this.lampLights.forEach((light, i) => {
      const p = sorted[i];
      if (!p) {
        light.intensity = 0;
        return;
      }
      const fade = Math.min(1, Math.max(0, (cutoff - p.dist) / 3));
      const flicker = 1 + Math.sin(time * 13 + p.x * 3.1) * 0.04 + Math.sin(time * 7.7 + p.z) * 0.04;
      light.position.set(p.x, p.y - 0.1, p.z + 0.05);
      light.intensity = 16 * fade * flicker;
    });
  }

  // If a building stands between the camera and the player, fade it so the player stays visible.
  fadeBuildings(dt, px, pz) {
    const o = this.ray.o.copy(this.camera.position);
    const d = this.ray.d.set(px, 0.9, pz).sub(o);
    for (const b of this.city.buildings) {
      const hit = rayHitsBox(o, d, b.box);
      const want = hit ? 0.16 : 1;
      if (Math.abs(b.opacity - want) < 0.005) continue;
      b.opacity += (want - b.opacity) * Math.min(1, dt * 9);
      const see = b.opacity < 0.99;
      for (const m of b.mats) {
        m.opacity = b.opacity;
        if (m.transparent !== see) {
          m.transparent = see;
          m.depthWrite = !see;
          m.needsUpdate = true;
        }
      }
    }
  }
}

// Does the line from o to o + d pass through the box? (The standard "slab" test.)
function rayHitsBox(o, d, box) {
  let t0 = 0;
  let t1 = 1;
  for (const [origin, dir, lo, hi] of [
    [o.x, d.x, box.x0, box.x1],
    [o.y, d.y, 0, box.top],
    [o.z, d.z, box.z0, box.z1],
  ]) {
    if (Math.abs(dir) < 1e-6) {
      if (origin < lo || origin > hi) return false;
      continue;
    }
    let a = (lo - origin) / dir;
    let b = (hi - origin) / dir;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return true;
}
