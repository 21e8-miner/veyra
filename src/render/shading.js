import * as THREE from 'three';

// Extra realism layered onto three.js's standard material. enhance(material, options) adds any of:
//
//   noise    procedural noise that breaks up colour and roughness, so nothing looks stamped out
//   wet      rain: noise-shaped puddles that darken and smooth the surface
//   mirror   planar reflections of the scene above the ground (see mirror.js)
//   caustics rippling light thrown by the canal
//   sss      subsurface scattering: light from behind glows through cloth, wax and skin
//   rim      fresnel rim light: edges seen side-on catch a cool outline
//
// Each works by inserting a few lines into the material's own shader, so lights, shadows and
// fog keep working as before.

// Values shared by every enhanced material. The view updates them once a frame.
export const shared = {
  uNoise: { value: noiseTexture() },
  uShadeTime: { value: 0 },
  uMirror: { value: null },
  uMirrorMatrix: { value: new THREE.Matrix4() },
  uMirrorOn: { value: 0 },
};

// Four octaves of value noise that tiles perfectly. Red and green hold two independent fields.
function noiseTexture() {
  const n = 256;
  const data = new Uint8Array(n * n * 4);
  const hash = (x, y, s) => {
    const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const octave = (u, v, cells, seed) => {
    const x = u * cells;
    const y = v * cells;
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const fx = x - xi;
    const fy = y - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const at = (i, j) => hash((xi + i) % cells, (yi + j) % cells, seed);
    const a = at(0, 0) + (at(1, 0) - at(0, 0)) * sx;
    const b = at(0, 1) + (at(1, 1) - at(0, 1)) * sx;
    return a + (b - a) * sy;
  };
  const fbm = (u, v, seed) => {
    let sum = 0;
    let amp = 0.5;
    for (let o = 0; o < 4; o++) {
      sum += octave(u, v, 6 << o, seed + o * 13) * amp;
      amp *= 0.5;
    }
    return sum / 0.9375;
  };
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4;
      data[i] = fbm(x / n, y / n, 1) * 255;
      data[i + 1] = fbm(x / n, y / n, 50) * 255;
      data[i + 3] = 255;
    }
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.needsUpdate = true;
  return t;
}

// The web of bright lines at the bottom of a pool. Two noise fields slide past each other, and the
// thin curves where they happen to be equal make a net that stretches and snaps like the real thing.
const CAUSTICS = `
  float causticWeb(vec2 p, float t) {
    p += (texture2D(uNoise, p * 0.05 + t * 0.006).rg - 0.5) * 1.6; // sway, so the net never looks like a grid
    float a = texture2D(uNoise, p * 0.23 + vec2(t * 0.021, t * 0.013)).r;
    float b = texture2D(uNoise, p * 0.23 - vec2(t * 0.016, t * 0.023)).g;
    float c = texture2D(uNoise, p * 0.31 + vec2(-t * 0.019, t * 0.026)).g;
    float web = smoothstep(0.17, 0.0, abs(a - b)) * 0.75 + smoothstep(0.15, 0.0, abs(b - c)) * 0.55;
    return web * web;
  }`;

export function enhance(material, o) {
  const key = JSON.stringify({ ...o, colour: undefined });
  const before = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'veyra:' + key;
  material.onBeforeCompile = (shader, renderer) => {
    if (before) before.call(material, shader, renderer);
    Object.assign(shader.uniforms, shared);

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vShadeWorld;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 shadeWorld = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          shadeWorld = instanceMatrix * shadeWorld;
        #endif
        vShadeWorld = (modelMatrix * shadeWorld).xyz;`);

    let f = shader.fragmentShader;
    const insert = (chunk, code, first = false) => {
      f = f.replace(`#include <${chunk}>`, first ? `${code}\n#include <${chunk}>` : `#include <${chunk}>\n${code}`);
    };
    const n = (x) => Number(x).toFixed(4);

    insert('common', `
      varying vec3 vShadeWorld;
      uniform sampler2D uNoise;
      uniform float uShadeTime;
      ${o.mirror ? 'uniform sampler2D uMirror; uniform mat4 uMirrorMatrix; uniform float uMirrorOn;' : ''}
      ${o.caustics ? CAUSTICS : ''}
      // One slanted projection that varies along floors and along walls facing any way.
      vec2 shadePlane(vec3 p) { return vec2(p.x + p.z * 0.73, p.z * 0.61 + p.y * 1.13); }`);

    // Colour: large stains and fine grit.
    insert('map_fragment', `
      float shadeWet = 0.0;
      vec3 shadeNoise = vec3(0.5);
      {
        vec2 sp = shadePlane(vShadeWorld);
        shadeNoise = vec3(texture2D(uNoise, sp * 0.043).r, texture2D(uNoise, sp * 0.31).g, texture2D(uNoise, sp * 0.31).r);
      }
      ${o.noise ? `diffuseColor.rgb *= 1.0 + (shadeNoise.x - 0.5) * ${n(o.noise * 1.5)} + (shadeNoise.y - 0.5) * ${n(o.noise * 0.7)};` : ''}
      ${o.grime ? `diffuseColor.rgb *= 1.0 - ${n(o.grime)} * (1.0 - smoothstep(0.0, 1.5, vShadeWorld.y + (shadeNoise.y - 0.5) * 1.6));` : ''}
      ${o.wet ? `
        float pool = texture2D(uNoise, vShadeWorld.xz * 0.027).g * 0.72 + texture2D(uNoise, vShadeWorld.xz * 0.12).r * 0.28;
        shadeWet = smoothstep(${n(1 - o.wet)}, ${n(1 - o.wet + 0.055)}, pool);
        diffuseColor.rgb *= mix(1.0, 0.32, shadeWet);` : ''}`);

    insert('roughnessmap_fragment', `
      ${o.noise ? `roughnessFactor = clamp(roughnessFactor + (shadeNoise.z - 0.5) * ${n(o.noise * 0.9)}, 0.04, 1.0);` : ''}
      ${o.wet ? 'roughnessFactor = mix(roughnessFactor, 0.05, shadeWet);' : ''}`);

    // Standing water lies flat over the bumps beneath it, with a slight tremble from the rain.
    if (o.wet) {
      insert('normal_fragment_maps', `
        {
          vec2 tremble = vec2(texture2D(uNoise, vShadeWorld.xz * 0.9 + uShadeTime * 0.11).r, texture2D(uNoise, vShadeWorld.xz * 0.9 - uShadeTime * 0.13).g) - 0.5;
          vec3 still = normalize(nonPerturbedNormal + (viewMatrix * vec4(tremble.x, 0.0, tremble.y, 0.0)).xyz * 0.09);
          normal = normalize(mix(normal, still, shadeWet));
        }`);
    }

    // Light arriving on the far side leaks through, tinted, strongest when you look toward it.
    if (o.sss) {
      const c = new THREE.Color(o.sss.colour ?? 0xffffff);
      insert('lights_physical_pars_fragment', `
        void RE_Direct_Translucent(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
          RE_Direct_Physical(directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
          float through = saturate(-dot(geometryNormal, directLight.direction));
          float toward = pow(saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.35))), 3.0);
          float wrap = saturate((dot(geometryNormal, directLight.direction) + 0.5) / 1.5) - saturate(dot(geometryNormal, directLight.direction));
          reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(${n(c.r)}, ${n(c.g)}, ${n(c.b)}) * (through * 0.3 + toward * 0.35 + wrap * 0.25) * ${n(o.sss.strength ?? 1)};
        }
        #undef RE_Direct
        #define RE_Direct RE_Direct_Translucent`);
    }

    if (o.caustics) {
      // Strongest at the canal (x 42-48, z 36-50), fading with distance and height.
      insert('emissivemap_fragment', `
        {
          vec2 away = max(vec2(42.0, 36.0) - vShadeWorld.xz, vShadeWorld.xz - vec2(48.0, 50.0));
          float near = 1.0 - smoothstep(0.0, 3.2, length(max(away, 0.0)));
          near *= 1.0 - smoothstep(0.2, 3.4, vShadeWorld.y);
          if (near > 0.001) {
            vec2 cp = abs(normalize(cross(dFdx(vShadeWorld), dFdy(vShadeWorld))).y) > 0.5 ? vShadeWorld.xz : vec2(vShadeWorld.x + vShadeWorld.z, vShadeWorld.y * 1.4);
            totalEmissiveRadiance += vec3(0.16, 0.95, 0.82) * causticWeb(cp, uShadeTime) * near * ${n(o.caustics)} * (0.35 + diffuseColor.rgb * 2.0);
          }
        }`);
    }

    const finish = [];
    if (o.mirror) {
      // Look the reflection up where this point sits on screen in the mirrored view. Bumps shift it
      // and roughness blurs it (by reading a smaller copy). Shallow angles reflect more.
      finish.push(`
        {
          vec4 mc = uMirrorMatrix * vec4(vShadeWorld.x, 0.0, vShadeWorld.z, 1.0);
          vec3 wn = inverseTransformDirection(normal, viewMatrix);
          vec2 muv = mc.xy / mc.w + wn.xz * ${n(o.mirror.ripple ?? 0.05)};
          float blur = clamp(roughnessFactor * 7.0, 0.0, 5.0);
          vec3 seen = min(textureLod(uMirror, muv, blur).rgb, vec3(4.0));
          float facing = saturate(dot(normal, normalize(vViewPosition)));
          float fresnel = 0.3 + 0.7 * pow(1.0 - facing, 2.5);
          float amount = ${o.wet ? `mix(${n(o.mirror.dry ?? 0.2)}, 1.0, shadeWet)` : '1.0'} * ${n(o.mirror.strength ?? 1)};
          outgoingLight = mix(outgoingLight, outgoingLight * 0.55, amount * fresnel * uMirrorOn) + seen * amount * fresnel * uMirrorOn;
        }`);
    }
    if (o.rim) {
      const c = new THREE.Color(o.rim.colour ?? 0x9db8ff);
      finish.push(`
        {
          float edge = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
          vec3 up = inverseTransformDirection(normal, viewMatrix);
          outgoingLight += vec3(${n(c.r)}, ${n(c.g)}, ${n(c.b)}) * edge * (0.45 + 0.55 * saturate(up.y + 0.4)) * ${n(o.rim.strength ?? 1)};
        }`);
    }
    if (finish.length) insert('opaque_fragment', finish.join('\n'), true);
    shader.fragmentShader = f;
  };
  return material;
}
