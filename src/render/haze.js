import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { shared } from './shading.js';

// Volumetric fog. For every pixel it works out how much lit mist lies between the camera and
// whatever that pixel shows: drifting ground fog, a halo round each lantern, and the guards'
// lamp beams, which are stepped through the real shadow maps so walls and stalls cut shafts in them.
//
// It runs at half resolution, since mist has no sharp edges, and is then laid over the picture.

const LAMPS = 8;
const BEAMS = 2;
const TOP = 4.5; // height of the fog layer

const quadVertex = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

export class HazePass extends Pass {
  constructor(camera, lampLights, beams) {
    super();
    this.camera = camera;
    this.lampLights = lampLights;
    this.beams = beams;
    this.depth = null; // the scene's depth, handed over by the view after it is drawn
    this.inside = 0;
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
    const many = (n, make) => Array.from({ length: n }, make);
    this.uniforms = {
      tDepth: { value: null },
      uNoise: shared.uNoise,
      uTime: shared.uShadeTime,
      uInverse: { value: new THREE.Matrix4() },
      uEye: { value: new THREE.Vector3() },
      uLampPos: { value: many(LAMPS, () => new THREE.Vector3()) },
      uLampColour: { value: many(LAMPS, () => new THREE.Color()) },
      uBeamPos: { value: many(BEAMS, () => new THREE.Vector3()) },
      uBeamDir: { value: many(BEAMS, () => new THREE.Vector3()) },
      uBeamColour: { value: many(BEAMS, () => new THREE.Color()) },
      uBeamCone: { value: many(BEAMS, () => new THREE.Vector2()) }, // cos of the half angle, range
      uBeamMatrix: { value: many(BEAMS, () => new THREE.Matrix4()) },
      uBeamShadow: { value: many(BEAMS, () => null) },
      uAmount: { value: 1 },
      uTint: { value: new THREE.Color(0x37507a) },
    };
    this.fogQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: quadVertex,
      fragmentShader: `
        #include <common>
        #include <packing>
        varying vec2 vUv;
        uniform sampler2D tDepth, uNoise;
        uniform float uTime, uAmount;
        uniform mat4 uInverse;
        uniform vec3 uEye, uTint;
        uniform vec3 uLampPos[${LAMPS}];
        uniform vec3 uLampColour[${LAMPS}];
        uniform vec3 uBeamPos[${BEAMS}], uBeamDir[${BEAMS}], uBeamColour[${BEAMS}];
        uniform vec2 uBeamCone[${BEAMS}];
        uniform mat4 uBeamMatrix[${BEAMS}];
        uniform sampler2D uBeamShadow[${BEAMS}];

        float mist(vec3 p) {
          vec2 drift = vec2(uTime * 0.012, uTime * 0.005);
          float a = texture2D(uNoise, p.xz * 0.022 + drift).r;
          float b = texture2D(uNoise, p.xz * 0.061 - drift * 1.7 + p.y * 0.03).g;
          return smoothstep(0.3, 0.75, a * 0.6 + b * 0.4);
        }

        // Light scattered toward the eye along the ray from t0 to t1 by a point light: an exact
        // formula, so halos are smooth and need no stepping.
        float halo(vec3 dir, vec3 light, float t0, float t1) {
          vec3 q = uEye - light;
          float b = dot(dir, q);
          float h = sqrt(max(dot(q, q) - b * b, 0.0) + 0.12);
          float window = max(0.0, 1.0 - h / 3.6);
          return (atan((t1 + b) / h) - atan((t0 + b) / h)) / h * window * window;
        }

        // One guard's lamp: walk the ray in ten steps, asking the lamp's own shadow map at each
        // whether light reaches that spot.
        vec3 beam(sampler2D shadow, mat4 toShadow, vec3 pos, vec3 aim, vec2 shape, vec3 colour, vec3 dir, float s0, float stepLen, float jitter) {
          if (dot(colour, vec3(1.0)) < 0.01) return vec3(0.0);
          float sum = 0.0;
          for (int k = 0; k < 10; k++) {
            vec3 p = uEye + dir * (s0 + (float(k) + jitter) * stepLen);
            vec3 v = p - pos;
            float d = length(v);
            float cone = smoothstep(shape.x, mix(shape.x, 1.0, 0.35), dot(v / max(d, 0.001), aim));
            if (cone <= 0.0 || d > shape.y) continue;
            vec4 sc = toShadow * vec4(p, 1.0);
            sc.xyz /= sc.w;
            float lit = step(sc.z - 0.003, unpackRGBAToDepth(textureLod(shadow, sc.xy, 0.0)));
            sum += cone * lit * (1.0 - d / shape.y) / (0.6 + d);
          }
          return colour * sum * stepLen * 0.0022;
        }

        void main() {
          float depth = texture2D(tDepth, vUv).r;
          vec4 far = uInverse * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
          vec3 end = far.xyz / far.w;
          vec3 dir = end - uEye;
          float t1 = min(length(dir), 90.0);
          dir = normalize(dir);
          float t0 = clamp((${TOP.toFixed(1)} - uEye.y) / min(dir.y, -0.001), 0.0, t1);
          float span = t1 - t0;

          vec3 mid = uEye + dir * mix(t0, t1, 0.65);
          float m = mist(mid);
          // Thicker near the ground.
          float low = 1.0 - clamp(end.y / ${TOP.toFixed(1)}, 0.0, 1.0);
          float amount = (1.0 - exp(-span * 0.075 * (0.25 + m * 1.2))) * (0.35 + 0.65 * low) * uAmount;
          vec3 light = uTint * amount;

          float density = (0.55 + 0.75 * m) * uAmount;
          for (int i = 0; i < ${LAMPS}; i++) light += uLampColour[i] * halo(dir, uLampPos[i], t0, t1) * 0.0009 * density;

          // Beams: a few steps through the slab where they shine, jittered per pixel to hide the steps.
          float s0 = clamp((2.0 - uEye.y) / min(dir.y, -0.001), 0.0, t1);
          float s1 = t1;
          float stepLen = (s1 - s0) / 10.0;
          float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
          if (stepLen > 0.0) {
            ${many(BEAMS, (_, i) => `light += beam(uBeamShadow[${i}], uBeamMatrix[${i}], uBeamPos[${i}], uBeamDir[${i}], uBeamCone[${i}], uBeamColour[${i}], dir, s0, stepLen, jitter) * density;`).join('\n            ')}
          }
          gl_FragColor = vec4(light, amount * 0.55);
        }`,
    }));
    this.mixUniforms = { tDiffuse: { value: null }, tHaze: { value: this.target.texture } };
    this.mixQuad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: this.mixUniforms,
      depthTest: false,
      depthWrite: false,
      vertexShader: quadVertex,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDiffuse, tHaze;
        void main() {
          vec2 px = 0.75 / vec2(textureSize(tHaze, 0));
          vec4 h = 0.25 * (texture2D(tHaze, vUv + px) + texture2D(tHaze, vUv - px) + texture2D(tHaze, vUv + vec2(px.x, -px.y)) + texture2D(tHaze, vUv + vec2(-px.x, px.y)));
          vec4 c = texture2D(tDiffuse, vUv);
          gl_FragColor = vec4(c.rgb * (1.0 - h.a) + h.rgb, c.a);
        }`,
    }));
  }

  setSize(w, h) {
    this.target.setSize(Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2)));
  }

  render(renderer, writeBuffer, readBuffer) {
    const u = this.uniforms;
    const cam = this.camera;
    u.tDepth.value = this.depth;
    u.uEye.value.copy(cam.position);
    u.uInverse.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse);
    u.uAmount.value = 1 - this.inside * 0.6; // thinner indoors
    this.lampLights.forEach((l, i) => {
      u.uLampPos.value[i].copy(l.position);
      u.uLampColour.value[i].copy(l.color).multiplyScalar(l.intensity);
    });
    this.beams.forEach(({ light }, i) => {
      const lit = light.intensity > 0 && light.shadow.map;
      u.uBeamColour.value[i].copy(light.color).multiplyScalar(lit ? light.intensity : 0);
      u.uBeamPos.value[i].copy(light.position);
      u.uBeamDir.value[i].copy(light.target.position).sub(light.position).normalize();
      u.uBeamCone.value[i].set(Math.cos(light.angle), light.distance);
      u.uBeamMatrix.value[i].copy(light.shadow.matrix);
      u.uBeamShadow.value[i] = light.shadow.map ? light.shadow.map.texture : null;
    });
    renderer.setRenderTarget(this.target);
    this.fogQuad.render(renderer);
    this.mixUniforms.tDiffuse.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.mixQuad.render(renderer);
  }
}
