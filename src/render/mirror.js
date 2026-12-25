import * as THREE from 'three';
import { shared } from './shading.js';

// Planar reflections. Before each frame the city is drawn once more, at low resolution, from a
// camera mirrored below the street. Wet cobbles, the canal and the bank's marble look their
// reflections up in that picture.
export class Mirror {
  // `surfaces` are the reflecting meshes themselves: they must not appear in their own reflection.
  constructor(scene, fx, surfaces, buildings) {
    this.scene = scene;
    this.fx = fx;
    this.surfaces = surfaces;
    this.buildings = buildings; // ones faded out of the way must not turn up in the puddles
    this.enabled = true;
    this.camera = new THREE.PerspectiveCamera();
    this.target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter,
    });
    shared.uMirror.value = this.target.texture;
    this.plane = new THREE.Plane();
    this.up = new THREE.Vector3();
    this.look = new THREE.Vector3();
  }

  setSize(w, h) {
    this.target.setSize(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  }

  render(renderer, camera) {
    shared.uMirrorOn.value = this.enabled ? 1 : 0;
    if (!this.enabled) return;
    camera.updateMatrixWorld();
    const cam = this.camera;
    const e = camera.matrixWorld.elements;
    // The same view, flipped through the ground.
    cam.position.set(camera.position.x, -camera.position.y, camera.position.z);
    cam.up.set(e[4], -e[5], e[6]);
    this.look.set(camera.position.x - e[8], -(camera.position.y - e[9]), camera.position.z - e[10]);
    cam.lookAt(this.look);
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);

    shared.uMirrorMatrix.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix)
      .multiply(cam.matrixWorldInverse);

    // Tilt the near plane to lie along the street, so nothing below it is drawn (Lengyel's method).
    this.plane.set(new THREE.Vector3(0, 1, 0), -0.03).applyMatrix4(cam.matrixWorldInverse);
    const c = new THREE.Vector4(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const p = cam.projectionMatrix.elements;
    const q = new THREE.Vector4((Math.sign(c.x) + p[8]) / p[0], (Math.sign(c.y) + p[9]) / p[5], -1, (1 + p[10]) / p[14]);
    c.multiplyScalar(2 / c.dot(q));
    p[2] = c.x;
    p[6] = c.y;
    p[10] = c.z + 1;
    p[14] = c.w;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();

    const shown = [...this.surfaces, ...this.buildings.filter((b) => b.opacity < 0.5).map((b) => b.group)].filter((m) => m.visible);
    for (const m of shown) m.visible = false;
    this.fx.visible = false;
    const autoUpdate = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false; // last frame's shadows are close enough in a blurred reflection
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.scene, cam);
    renderer.setRenderTarget(null);
    renderer.shadowMap.autoUpdate = autoUpdate;
    this.fx.visible = true;
    for (const m of shown) m.visible = true;
  }
}
