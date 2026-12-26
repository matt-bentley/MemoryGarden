import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { terrainHeight } from '../core/utils';
import { sunDirection } from './Sky';

const width = 1.45;
const depth = 0.97;

function shoreline(angle: number, phase: number): number {
  return 1 + 0.12 * Math.sin(angle * 3 + phase) + 0.074 * Math.cos(angle * 5 - phase)
    + 0.045 * Math.sin(angle * 9 + phase) + 0.026 * Math.sin(angle * 17 - phase);
}

export class Puddle {
  readonly water: Reflector;
  private readonly material: THREE.ShaderMaterial;
  private readonly wakes = Array.from({ length: 4 }, () => new THREE.Vector3(0, 0, -10));
  private nextWake = 0;
  private nearby = false;
  private lastStep = new THREE.Vector3(Infinity, 0, 0);

  constructor(x: number, z: number) {
    const base = terrainHeight(x, z);
    const geometry = new THREE.RingGeometry(0, 1, 112, 9);
    const vertices = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const normal = new THREE.Vector3(terrainHeight(x - 0.5, z) - terrainHeight(x + 0.5, z), 1,
      terrainHeight(x, z - 0.5) - terrainHeight(x, z + 0.5)).normalize();
    const orientation = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
    const inverse = orientation.clone().invert();
    const local = new THREE.Vector3();
    for (let index = 0; index < vertices.count; index++) {
      const across = vertices.getX(index);
      const along = -vertices.getY(index);
      const scale = 1.29 * shoreline(Math.atan2(along, across), x);
      const dx = across * scale * width;
      const dz = along * scale * depth;
      local.set(dx, terrainHeight(x + dx, z + dz) - base + 0.023, dz).applyQuaternion(inverse);
      vertices.setXYZ(index, local.x, local.y, local.z);
      uv.setXY(index, Math.hypot(across, along) * 1.29, 0);
    }
    const shader = {
      uniforms: {
        tDiffuse: { value: null }, textureMatrix: { value: new THREE.Matrix4() }, color: { value: new THREE.Color() },
        uTime: { value: 0 }, uWakes: { value: this.wakes }, uReflection: { value: 0 },
        uSun: { value: sunDirection }, uNormal: { value: normal }, uOrigin: { value: new THREE.Vector2(x, z) },
      },
      vertexShader: /* glsl */ `
        uniform mat4 textureMatrix;
        varying vec4 projected;
        varying vec3 world;
        varying float radius;
        void main() {
          radius = uv.x;
          world = (modelMatrix * vec4(position, 1.)).xyz;
          projected = textureMatrix * vec4(position, 1.);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform float uTime, uReflection;
        uniform vec3 uWakes[4], uSun, uNormal;
        uniform vec2 uOrigin;
        varying vec4 projected;
        varying vec3 world;
        varying float radius;
        float hash(vec2 point) {
          vec3 p = fract(point.xyx * vec3(.1031, .1030, .0973));
          p += dot(p, p.yzx + 33.33);
          return fract((p.x + p.y) * p.z);
        }
        float noise(vec2 point) {
          vec2 cell = floor(point), blend = smoothstep(0., 1., fract(point));
          return mix(mix(hash(cell), hash(cell + vec2(1,0)), blend.x),
                     mix(hash(cell + vec2(0,1)), hash(cell + 1.), blend.x), blend.y);
        }
        void main() {
          vec2 point = world.xz;
          float sand = noise(point * 145.);
          float mud = noise(point * 8.) * .64 + noise(point * 37.) * .36;
          float edge = radius + .14 * (mud - .5) + .035 * (sand - .5);
          vec2 waves = vec2(sin(point.x * 17. + uTime + sin(point.y * 9.)), cos(point.y * 28. - uTime * 1.3)) * .006;
          for (int index = 0; index < 4; index++) {
            vec2 delta = point - uOrigin - uWakes[index].xy;
            float age = uTime - uWakes[index].z;
            float ring = length(delta) - age * 1.55;
            waves += delta / max(.01, length(delta)) * cos(ring * 43.) * exp(-ring * ring * 22.) * .12 * (1. - smoothstep(.1, 1.4, age));
          }
          vec3 normal = normalize(uNormal + vec3(waves.x, 0., waves.y));
          vec3 view = normalize(cameraPosition - world);
          vec3 reflected = reflect(-view, normal);
          float fresnel = pow(1. - max(dot(view, normal), 0.), 3.);
          vec3 sky = mix(vec3(.38,.38,.32), vec3(.24,.47,.65), smoothstep(0., .75, reflected.y));
          if (uReflection > 0.) sky = mix(sky, texture2D(tDiffuse, projected.xy / projected.w + waves * .34).rgb, uReflection);
          vec3 earth = mix(vec3(.047,.026,.015), vec3(.29,.18,.093), mud) * (.6 + sand * .8);
          vec3 bottom = mix(earth * .65, vec3(.078,.104,.082), .65 * (1. - smoothstep(.48, 1., edge)));
          float water = 1. - smoothstep(.965, 1.01, edge);
          vec3 pool = mix(bottom, sky, (.31 + fresnel * .54) * (1. - .48 * smoothstep(.65, 1., edge)));
          pool += vec3(4.,3.4,2.2) * pow(max(dot(reflected, uSun), 0.), 520.);
          pool += vec3(.15,.135,.105) * smoothstep(.94, .988, edge) * (.35 + mud);
          gl_FragColor = vec4(mix(earth, pool, water), (1. - smoothstep(1., 1.22, edge)) * mix(.63, .96, water));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    };
    this.water = new Reflector(geometry, { shader, textureWidth: 256, textureHeight: 256, multisample: 0 });
    this.water.position.set(x, base, z);
    this.water.quaternion.copy(orientation);
    this.material = this.water.material as THREE.ShaderMaterial;
    this.material.transparent = true;
    this.material.depthWrite = false;
    this.material.uniforms.uWakes.value = this.wakes;
    const reflect = this.water.onBeforeRender.bind(this.water);
    this.water.onBeforeRender = (renderer, scene, camera, shape, material, group) => {
      const distance = camera.position.distanceTo(this.water.position);
      const weight = this.nearby && !renderer.getRenderTarget() && renderer.extensions.has('EXT_color_buffer_float')
        ? 1 - THREE.MathUtils.smoothstep(distance, 9.5, 12) : 0;
      if (weight > 0) reflect(renderer, scene, camera, shape, material, group);
      this.material.uniforms.uReflection.value = weight;
    };
  }

  update(dt: number, position: THREE.Vector3, grounded: boolean): boolean {
    const clock = this.material.uniforms.uTime;
    clock.value += dt;
    const { x, z } = this.water.position;
    const dx = position.x - x, dz = position.z - z;
    this.nearby = dx * dx + dz * dz < 5.5 ** 2;
    const wet = grounded && Math.hypot(dx / width, dz / depth) < shoreline(Math.atan2(dz / depth, dx / width), x);
    if (!wet) this.lastStep.x = Infinity;
    else if (this.lastStep.distanceToSquared(position) > 0.27) {
      this.wakes[this.nextWake].set(dx, dz, clock.value);
      this.nextWake = (this.nextWake + 1) % this.wakes.length;
      this.lastStep.copy(position);
    }
    return wet;
  }
}