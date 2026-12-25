import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { TILE } from '../config.js';
import { BANK } from '../map.js';
import { makeTextures } from './textures.js';
import { buildCity } from './city.js';
import { buildRoofs } from './roofs.js';
import { PlayerFigure, GuardFigure } from './actors.js';
import { shared } from './shading.js';
import { Mirror } from './mirror.js';
import { HazePass } from './haze.js';
import { Rain, BlinkEffect, Splashes, Motes, EchoEffect, ThreadEffect } from './effects.js';

const S = 1 / TILE;
const NIGHT = 0x070b14;
const CAMERA_OFFSET = new THREE.Vector3(0, 16.5, 10.5); // high and to the south, looking down
const LAMP_LIGHTS = 8; // how many lanterns cast real light at once
const LAMP_REACH = 15;
const MAX_RATIO = 1.5; // sharper than this costs a lot and is hard to see under rain and glow
const BEAMS = 2; // how many guard lamps are real, shadow-casting lights at once
const ROOF = new THREE.Vector4(BANK.x0, BANK.y0, BANK.x1, BANK.y1); // no rain falls inside the bank

// Final colour pass: darkens the corners and leans shadows cool and highlights warm.
const GRADE = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float luma = dot(c.rgb, vec3(0.2126, 0.7152, 0.0722));
      c.rgb = mix(c.rgb * vec3(0.95, 0.99, 1.07), c.rgb * vec3(1.06, 1.0, 0.92), smoothstep(0.0, 0.6, luma));
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - smoothstep(0.28, 0.95, dot(d, d) * 2.2) * 0.75;
      // A little film grain keeps dark areas from looking flat.
      float grain = fract(sin(dot(vUv * 800.0 + uTime, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
      c.rgb += grain * 0.012;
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

    // See-through effects live in their own group so the ambient shadow pass can skip them.
    const fx = (this.fx = new THREE.Group());
    scene.add(fx);

    const tex = makeTextures();
    this.city = buildCity(scene, game.map, tex, fx);
    this.roofs = buildRoofs(scene, game.map, tex, fx, this.city.materials, this.city.lamps);
    this.lampLights = [];
    for (let i = 0; i < LAMP_LIGHTS; i++) {
      const l = new THREE.PointLight(0xffb060, 0, 11, 2);
      scene.add(l);
      this.lampLights.push(l);
    }

    this.playerFigure = new PlayerFigure(scene);
    this.guardFigures = game.guards.map((g) => new GuardFigure(scene, tex.icons, fx, g));
    this.beams = [];
    for (let i = 0; i < BEAMS; i++) {
      const l = new THREE.SpotLight(0xffffff, 0, 8, 0.6, 0.35, 1.4);
      l.castShadow = true;
      l.shadow.mapSize.set(1024, 1024);
      l.shadow.camera.near = 0.25;
      l.shadow.bias = -0.002;
      scene.add(l, l.target);
      this.beams.push({ light: l, figure: null });
    }
    this.flashLight = new THREE.PointLight(0x37d6c0, 0, 9, 2);
    scene.add(this.flashLight);
    this.rain = new Rain(fx, ROOF);
    this.splashes = new Splashes(fx, ROOF);
    this.blink = new BlinkEffect(fx, this.flashLight);
    this.motes = new Motes(fx, [
      { x: 45, z: 43, w: 5.5, d: 13, y: -0.4, count: 70, height: 3 },
      { x: 74.5, z: 8, w: 22, d: 13, y: 5, count: 80, height: 5 },
      { x: 74.5, z: 15, w: 20, d: 2, count: 30 },
      { x: 83, z: 45, w: 2, d: 1.5, y: 2.5, count: 12, height: 2 },
      ...this.city.grateSpots.map(([x, z]) => ({ x, z, w: 0.8, d: 0.8, count: 7, height: 2.2 })),
    ], ROOF);
    game.player.onBlink = (from, to) => this.blink.play(from, to);

    // Echo and Thread: effects, the aiming ring under the cursor, and a diamond over each Thread target.
    this.echo = new EchoEffect(fx, this.flashLight);
    this.thread = new ThreadEffect(fx);
    game.onEcho = (point) => this.echo.play(point);
    game.onThread = (target) => {
      this.thread.play(this.handPosition(), this.targetPosition(target));
      if (target.kind === 'barrel') this.city.threadMeshes[target.id].userData.kick = 1;
    };
    this.reticleMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false });
    this.reticle = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 32).rotateX(-Math.PI / 2), this.reticleMat);
    fx.add(this.reticle);
    this.tealBright = new THREE.Color(0.4, 2.4, 2.1);
    this.tealDim = new THREE.Color(0.1, 0.5, 0.45);
    this.grey = new THREE.Color(0.35, 0.38, 0.42);
    this.marks = game.map.threadTargets.map((t) => {
      const mark = new THREE.Mesh(new THREE.OctahedronGeometry(0.13), new THREE.MeshBasicMaterial({ color: this.tealBright.clone() }));
      fx.add(mark);
      return { target: t, mark };
    });
    this.bankEntry = this.city.buildings.find((b) => b.kind === 'bank');
    this.alarmRed = new THREE.Color(0xff3a2a);
    this.raycaster = new THREE.Raycaster();
    this.ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

    // The goal: a brass diamond turning above the bank door, with a ring on the ground.
    const brass = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 0.6) });
    this.goal = new THREE.Mesh(new THREE.OctahedronGeometry(0.3), brass);
    this.goalRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 4).rotateX(-Math.PI / 2), brass);
    this.goalRing.position.set(game.goal.x * S, 0.04, game.goal.y * S);
    fx.add(this.goal, this.goalRing);

    const size = new THREE.Vector2(1, 1);
    const targetBuffer = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1),
    });
    this.composer = new EffectComposer(renderer, targetBuffer);
    const main = new RenderPass(scene, this.camera);
    const renderMain = main.render.bind(main);
    main.render = (r, writeBuffer, readBuffer, ...rest) => {
      renderMain(r, writeBuffer, readBuffer, ...rest);
      this.haze.depth = readBuffer.depthTexture; // the fog needs to know how far away everything is
    };
    this.composer.addPass(main);
    this.mirror = new Mirror(scene, fx, this.city.mirrorSurfaces, this.city.buildings);
    // Ambient shadowing: darkens creases where walls meet the ground and objects sit on it.
    this.ao = new GTAOPass(scene, this.camera, 1, 1);
    this.ao.updateGtaoMaterial({ radius: 0.7, distanceExponent: 1.4, thickness: 1.2, scale: 1.25, samples: 8 });
    this.ao.blendIntensity = 1;
    const renderAo = this.ao.render.bind(this.ao);
    // The pass sees every object as solid, so leave out the effects and any building that is
    // faded out (otherwise the bank's invisible roof would shade the room below it).
    this.ao.render = (...args) => {
      fx.visible = false;
      const hidden = this.city.buildings.filter((b) => b.opacity < 0.5 && b.group.visible);
      for (const b of hidden) b.group.visible = false;
      renderAo(...args);
      for (const b of hidden) b.group.visible = true;
      fx.visible = true;
    };
    this.composer.addPass(this.ao);
    this.haze = new HazePass(this.camera, this.lampLights, this.beams);
    this.composer.addPass(this.haze);
    this.bloom = new UnrealBloomPass(size, 0.55, 0.65, 0.9);
    this.composer.addPass(this.bloom);
    this.grade = new ShaderPass(GRADE);
    this.composer.addPass(this.grade);
    this.composer.addPass(new OutputPass());

    this.time = 0;
    this.alarmMix = 0; // eases to 1 while the alarm rings; lanterns redden with it
    this.inside = false;
    this.quality = 0; // 0 = everything on; rises if the computer cannot keep up
    this.slow = 0;
    this.settle = 0;
    this.ray = { o: new THREE.Vector3(), d: new THREE.Vector3() };
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const ratio = Math.min(window.devicePixelRatio || 1, this.quality >= 3 ? 1 : MAX_RATIO);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
    // Soft effects do not need full resolution.
    const mirrorScale = Math.min(0.5, 900 / (w * ratio));
    this.mirror.setSize(w * ratio * mirrorScale, h * ratio * mirrorScale);
    this.ao.setSize(Math.round((w * ratio) / 2), Math.round((h * ratio) / 2));
    this.bloom.setSize(Math.round((w * ratio) / 2), Math.round((h * ratio) / 2));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  // Called with the real time between frames. If frames stay slow, turn off the costliest effects
  // one step at a time: ambient shadowing, then reflections and fog, then sharpness, then
  // shadow detail and rain.
  adapt(frameSeconds) {
    if (this.quality >= 4 || document.visibilityState !== 'visible' || frameSeconds > 1) return;
    this.settle += frameSeconds;
    if (this.settle < 3) return; // ignore the stutter while the page first loads
    this.slow = frameSeconds > 1 / 45 ? this.slow + frameSeconds : Math.max(0, this.slow - frameSeconds * 2);
    if (this.slow < 1.5) return;
    this.slow = 0;
    this.settle = 1.5;
    this.quality++;
    if (this.quality === 1) this.ao.enabled = false;
    if (this.quality === 2) this.mirror.enabled = this.haze.enabled = false;
    if (this.quality === 3) this.resize();
    if (this.quality === 4) {
      this.moon.shadow.mapSize.set(1024, 1024);
      this.moon.shadow.map?.dispose();
      this.moon.shadow.map = null;
      this.rain.lines.visible = false;
    }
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
    this.target.y += (game.player.z - this.target.y) * ease; // rise with the player onto the roofs
    this.camera.position.copy(this.target).add(CAMERA_OFFSET);
    this.camera.lookAt(this.target.x, this.target.y + 0.6, this.target.z - 0.8);

    // Keep the moon's shadow area centred on the view, in whole steps so shadows do not shimmer.
    const mx = Math.round(this.target.x);
    const mz = Math.round(this.target.z);
    this.moon.position.set(mx - 16, 30, mz + 18);
    this.moon.target.position.set(mx, 0, mz);

    this.inside = game.map.inBank(Math.floor(game.player.x / TILE), Math.floor(game.player.y / TILE));
    this.playerFigure.update(dt, game.player, time);
    game.guards.forEach((g, i) => {
      this.guardFigures[i].update(dt, g, time);
    });
    this.assignBeams();
    this.city.bank.update(dt, time, game);
    this.roofs.update(dt, time, game);
    this.updateSpells(dt, time);
    this.blink.update(dt);
    this.flashLight.intensity = Math.max(this.blink.flash * 45, this.echo.flash * 30);
    this.rain.update(time, this.target);
    this.alarmMix += ((game.job.alarm ? 1 : 0) - this.alarmMix) * Math.min(1, dt * 2);
    // How many screen pixels one world unit covers at a distance of one unit; sizes the point effects.
    const pixelsPerUnit = this.renderer.domElement.height / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    this.splashes.update(time, this.target, pixelsPerUnit);
    this.motes.update(time, pixelsPerUnit, this.bankEntry.opacity < 0.5);
    this.grade.uniforms.uTime.value = time % 100;
    this.city.update(time);
    this.updateLamps(time);
    this.fadeBuildings(dt, px, pz);

    // The goal marker appears over the hideout once you carry the core.
    this.goal.visible = this.goalRing.visible = game.job.core && !game.job.done;
    this.goalRing.position.set(game.goal.x * S, 0.04, game.goal.y * S);
    this.goal.position.set(game.goal.x * S, 1.5 + Math.sin(time * 2) * 0.12, game.goal.y * S);
    this.goal.rotation.y = time * 1.5;
    this.goalRing.rotation.y = -time * 0.8;

    shared.uShadeTime.value = time;
    this.haze.inside += ((this.inside ? 1 : 0) - this.haze.inside) * Math.min(1, dt * 3);
    this.mirror.render(this.renderer, this.camera);
    this.composer.render(dt);
  }

  // Lend the real beam lights to the guards nearest the player. A guard keeps the light they
  // have while they stay among the nearest, so beams do not swap back and forth.
  assignBeams() {
    const near = this.guardFigures
      .filter((f) => f.beam.on)
      .map((f) => ({ f, d: Math.hypot(f.beam.position.x - this.target.x, f.beam.position.z - this.target.z) }))
      .filter((x) => x.d < 26)
      .sort((a, b) => a.d - b.d)
      .slice(0, BEAMS)
      .map((x) => x.f);
    for (const b of this.beams) if (!near.includes(b.figure)) b.figure = null;
    for (const f of near) {
      if (this.beams.some((b) => b.figure === f)) continue;
      this.beams.find((b) => !b.figure).figure = f;
    }
    for (const { light, figure } of this.beams) {
      light.shadow.autoUpdate = !!figure;
      if (!figure) {
        light.intensity = 0;
        continue;
      }
      const b = figure.beam;
      light.color.copy(b.color);
      light.intensity = b.intensity;
      light.distance = b.range;
      light.angle = b.angle;
      light.position.copy(b.position);
      light.target.position.copy(b.target);
    }
  }

  // Where the mouse points on the ground, in map pixels. The game uses it to aim Echo and Thread.
  pick(mouse) {
    const ndc = new THREE.Vector2((mouse.x / window.innerWidth) * 2 - 1, -(mouse.y / window.innerHeight) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.ground, new THREE.Vector3());
    return hit ? { x: hit.x / S, y: hit.z / S } : null;
  }

  handPosition() {
    return this.playerFigure.spark.getWorldPosition(new THREE.Vector3());
  }

  targetPosition(target) {
    const heights = { lever: 1.75, barrel: 0.9, vent: 0.6, key: 1.0, ledger: 1.0, purse: 0.35, core: 1.45 };
    const kind = target.kind === 'item' ? target.item.kind : target.kind;
    return new THREE.Vector3(target.x * S, heights[kind] ?? 0.9, target.y * S);
  }

  updateSpells(dt, time) {
    const game = this.game;
    this.echo.update(dt);
    this.thread.update(dt);

    // The ring under the cursor is teal where Echo would work and grey where it would not.
    const echo = game.echoCheck();
    this.reticle.position.set(game.aim.x * S, 0.05, game.aim.y * S);
    this.reticleMat.color.copy(echo.ok ? this.tealBright : this.grey);
    this.reticle.scale.setScalar(echo.ok ? 1 + Math.sin(time * 6) * 0.06 : 0.8);

    // Thread marks: small and steady normally, large when the cursor is on one,
    // bright with a guide line only if it can actually be pulled from here.
    const aimed = game.threadCheck();
    for (const { target, mark } of this.marks) {
      const p = this.targetPosition(target);
      const hot = aimed.target === target;
      mark.visible = target.active !== false;
      mark.position.set(p.x, p.y + 0.45 + Math.sin(time * 2.5 + p.x) * 0.05, p.z);
      mark.rotation.y = time * 1.6;
      mark.scale.setScalar(hot ? 1.9 : 1);
      mark.material.color.copy(hot && !aimed.ok ? this.tealDim : this.tealBright);
    }
    this.thread.aim(this.handPosition(), aimed.ok ? this.targetPosition(aimed.target) : null);

    // The gate sinks into the ground when open; the lever swings over; a yanked barrel hops and spins.
    const city = this.city;
    const open = game.map.gate.open;
    city.gate.position.y += ((open ? -2.75 : 0) - city.gate.position.y) * Math.min(1, dt * 5);
    city.lever.rotation.z += ((open ? -0.7 : 0.7) - city.lever.rotation.z) * Math.min(1, dt * 10);
    for (const id in city.threadMeshes) {
      const mesh = city.threadMeshes[id];
      if (!mesh.userData.kick) continue;
      const k = (mesh.userData.kick = Math.max(0, mesh.userData.kick - dt * 1.7));
      mesh.position.y = 0.4 + Math.sin((1 - k) * Math.PI) * 0.55;
      mesh.rotation.x = (1 - k) * Math.PI * 2;
    }
  }

  // Real light is expensive, so only the lanterns nearest the view cast it.
  // Each one dims smoothly as it nears the cut-off, so they never pop on or off.
  // Indoors and outdoors have separate sets: lamps inside the bank only light it while you are in it.
  updateLamps(time) {
    const lamps = this.city.lamps.filter((p) => !!p.inside === this.inside);
    const t = this.target;
    for (const p of lamps) p.dist = Math.hypot(p.x - t.x, p.z - (t.z - 1));
    // (t.y is the player's height; lamps are picked by distance across the map, not height.)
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
      // When the alarm rings, the lanterns turn red.
      light.color.setHex(p.color || 0xffb060).lerp(this.alarmRed, this.alarmMix * (0.75 + 0.25 * Math.sin(time * 8)));
    });
    // The bank's dome light shines down through the roof only when the roof is shown.
    for (const b of this.city.buildings) for (const l of b.lights) l.light.intensity = l.intensity * b.opacity;
    this.city.bank.group.visible = this.bankEntry.opacity < 0.99;
  }

  // If a building stands between the camera and the player, fade it so the player stays visible.
  fadeBuildings(dt, px, pz) {
    const o = this.ray.o.copy(this.camera.position);
    const d = this.ray.d.set(px, this.game.player.z + 0.9, pz).sub(o);
    for (const b of this.city.buildings) {
      const hit = rayHitsBox(o, d, b.box);
      // Inside the bank, its shell disappears entirely so you can see the rooms.
      const want = b === this.bankEntry && this.inside ? 0 : hit ? 0.16 : 1;
      if (Math.abs(b.opacity - want) < 0.005) continue;
      b.opacity += (want - b.opacity) * Math.min(1, dt * 9);
      const see = b.opacity < 0.99;
      for (const m of b.mats) {
        // Glowing parts are far brighter than white, so they must fade harder to disappear with the rest.
        m.opacity = m.isMeshBasicMaterial ? b.opacity ** 3 : b.opacity;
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
