import * as THREE from 'three';
import type { Reflector } from 'three/addons/objects/Reflector.js';

export function cacheReflection(water: Reflector, near: number, far: number, active = () => true): void {
  const reflect = water.onBeforeRender.bind(water);
  const weight = (water.material as THREE.ShaderMaterial).uniforms.uReflection;
  const position = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  let updated = -Infinity;
  water.onBeforeRender = (renderer, scene, camera, geometry, material, group) => {
    if (renderer.getRenderTarget() || !active() || !renderer.extensions.has('EXT_color_buffer_float')) {
      weight.value = 0;
      return;
    }
    weight.value = 1 - THREE.MathUtils.smoothstep(camera.position.distanceTo(water.position), near, far);
    if (weight.value <= 0) return;
    const now = performance.now();
    if (now - updated < 48 && position.distanceToSquared(camera.position) < 0.04 &&
        Math.abs(rotation.dot(camera.quaternion)) > 0.99985) return;
    reflect(renderer, scene, camera, geometry, material, group);
    position.copy(camera.position);
    rotation.copy(camera.quaternion);
    updated = now;
  };
}