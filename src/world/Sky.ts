import * as THREE from 'three';
import { makeRng } from '../core/utils';

export const sunDirection = new THREE.Vector3(0.6, 0.29, 0.88).normalize();

export class Sky {
  group = new THREE.Group();
  private time = { value: 0 };
  readonly midnight = { value: false };

  constructor() {
    const rng = makeRng(8841);
    const data = Uint8Array.from({ length: 256 * 256 }, () => rng() * 256);
    const noise = new THREE.DataTexture(data, 256, 256, THREE.RedFormat);
    noise.wrapS = noise.wrapT = THREE.RepeatWrapping;
    noise.minFilter = noise.magFilter = THREE.LinearFilter;
    noise.needsUpdate = true;

    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTime: this.time,
        uNight: this.midnight,
        uNoise: { value: noise },
        uSun: { value: sunDirection },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDirection;
        void main() {
          vDirection = position;
          gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform bool uNight;
        uniform sampler2D uNoise;
        uniform vec3 uSun;
        varying vec3 vDirection;

        float landscape(vec2 point) {
          float value = 0.0;
          float weight = 0.52;
          for (int octave = 0; octave < 6; octave++) {
            value += weight * texture2D(uNoise, point / 256.0).r;
            point = mat2(1.65, 1.24, -1.24, 1.65) * point;
            weight *= 0.51;
          }
          return value;
        }

        void main() {
          vec3 ray = normalize(vDirection);
          float altitude = max(ray.y, 0.0);
          float distanceToSun = length(ray - uSun);
          float warmth = exp(-distanceToSun * 3.8);
          vec3 sunlight = vec3(1.0, 0.58, 0.23);
          vec3 horizon = vec3(1.0, 0.66, 0.38);
          vec3 sky = mix(horizon, vec3(0.21, 0.55, 0.87), smoothstep(0.0, 0.36, altitude));
          sky = mix(sky, vec3(0.036, 0.21, 0.52), smoothstep(0.25, 0.95, altitude));
          sky += sunlight * warmth * 1.5;
          if (!uNight && altitude > 0.08) {
            vec2 plane = ray.xz / (altitude + 0.06) * vec2(1.5, 2.8) + vec2(uTime * 0.018, 0.0);
            float density = landscape(plane);
            float edge = landscape(plane + uSun.xz * 0.1);
            vec3 cloud = mix(vec3(0.55, 0.51, 0.53), vec3(1.45, 1.22, 0.91), clamp(0.72 + (density - edge) * 3.5, 0.0, 1.0));
            cloud += sunlight * warmth;
            sky = mix(sky, cloud, smoothstep(0.45, 0.66, density) * smoothstep(0.08, 0.22, altitude) * 0.88);
          }
          sky += sunlight * (1.8 * exp(-distanceToSun * 14.0) + 5.0 * exp(-distanceToSun * 48.0));
          sky += vec3(12.0, 10.0, 6.0) * (1.0 - smoothstep(0.024, 0.027, distanceToSun));
          if (uNight) {
            sky = mix(vec3(0.095, 0.16, 0.31), vec3(0.003, 0.006, 0.038), smoothstep(0.04, 0.48, altitude));
            vec2 stars = vec2(atan(ray.x, ray.z), asin(clamp(ray.y, -1.0, 1.0))) * 38.0;
            float seed = texture2D(uNoise, (floor(stars) + 0.5) / 256.0).r;
            float star = length(fract(stars) - vec2(seed, fract(seed * 67.0)));
            sky += step(0.77, seed) * (1.0 - smoothstep(0.0, 0.095, star)) * (1.6 + sin(uTime * 2.0 + seed * 157.0));
            float trail = mod(uTime, 9.0);
            vec2 meteor = vec2(fract(stars.x / 60.0) - 0.84 + trail * 0.62, altitude - 0.38 + trail * 0.22);
            sky += vec3(1.4, 2.0, 2.4) * (1.0 - smoothstep(0.0, 0.003, abs(meteor.y - meteor.x * 0.355))) * step(0.0, meteor.x) * (1.0 - smoothstep(0.0, 0.15, meteor.x));
            float moon = length(ray - normalize(vec3(0.42, 0.203, 0.91)));
            sky += vec3(0.25, 0.55, 0.92) * exp(-moon * 12.0);
            sky += vec3(2.6, 2.5, 1.8) * (1.0 - smoothstep(0.048, 0.051, moon));
          }
          if (ray.y < 0.26) {
            vec2 bearing = normalize(ray.xz);
            float ridge = 0.04 + 0.22 * landscape(bearing * 4.3);
            float trees = texture2D(uNoise, bearing * 3.8).r * 0.014;
            float woods = 0.01 + 0.17 * landscape(bearing * 6.2 + 34.0) + trees;
            vec3 haze = sunlight * warmth * 0.78;
            sky = mix(sky, uNight ? vec3(0.043, 0.065, 0.14) : vec3(0.44, 0.46, 0.48) + haze, 0.78 * smoothstep(-0.003, 0.003, ridge - ray.y));
            sky = mix(sky, uNight ? vec3(0.017, 0.034, 0.077) : vec3(0.17, 0.29, 0.29) + haze, 0.86 * smoothstep(-0.002, 0.002, woods - ray.y));
          }
          gl_FragColor = vec4(sky, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(320, 32, 20), material);
    dome.frustumCulled = false;
    dome.renderOrder = 100;
    this.group.add(dome);
  }

  update(dt: number): void {
    this.time.value += dt;
  }
}