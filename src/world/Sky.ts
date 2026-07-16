import * as THREE from 'three';
import { makeRng } from '../core/utils';

/** Golden-hour gradient sky dome + drifting puffy clouds + sun disc. */
export class Sky {
  group = new THREE.Group();
  private clouds: THREE.Group[] = [];

  constructor() {
    // Gradient dome via vertex-colored shader
    const skyGeo = new THREE.SphereGeometry(320, 24, 16);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color('#8bbbd2') },
        zenithColor: { value: new THREE.Color('#5f91bd') },
        midColor: { value: new THREE.Color('#c9d2c4') },
        botColor: { value: new THREE.Color('#df9c6c') },
        horizonColor: { value: new THREE.Color('#f2c28d') },
        sunGlowColor: { value: new THREE.Color('#ffd49a') },
        sunDirection: { value: new THREE.Vector3(-140, 55, -260).normalize() },
      },
      vertexShader: /* glsl */ `
        varying vec3 vPos;
        void main() {
          vPos = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 topColor;
        uniform vec3 zenithColor;
        uniform vec3 midColor;
        uniform vec3 botColor;
        uniform vec3 horizonColor;
        uniform vec3 sunGlowColor;
        uniform vec3 sunDirection;
        varying vec3 vPos;
        void main() {
          vec3 direction = normalize(vPos);
          float h = direction.y;
          float upperBlend = smoothstep(-0.01, 0.3, h);
          vec3 col = mix(midColor, topColor, upperBlend);
          col = mix(botColor, col, smoothstep(-0.16, 0.025, h));

          float horizon = exp(-abs(h) * 13.0);
          col = mix(col, horizonColor, horizon * 0.48);
          col = mix(col, zenithColor, smoothstep(0.36, 0.92, h) * 0.72);

          float sunFacing = max(dot(direction, sunDirection), 0.0);
          float broadGlow = pow(sunFacing, 9.0) * 0.22;
          float tightGlow = pow(sunFacing, 70.0) * 0.5;
          col = mix(col, sunGlowColor, broadGlow + tightGlow);

          float dither = fract(sin(dot(direction.xz * 913.7, vec2(12.9898, 78.233))) * 43758.5453);
          col += (dither - 0.5) / 255.0;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    this.group.add(new THREE.Mesh(skyGeo, skyMat));

    // Warm sun disc low on the horizon
    const sun = new THREE.Mesh(
      new THREE.CircleGeometry(10, 48),
      new THREE.MeshBasicMaterial({ color: '#fff4c9', fog: false }),
    );
    sun.position.set(-140, 55, -260);
    sun.lookAt(0, 0, 0);
    this.group.add(sun);
    const glow = new THREE.Mesh(
      new THREE.CircleGeometry(52, 64),
      new THREE.ShaderMaterial({
        uniforms: {
          uColor: { value: new THREE.Color('#ffd093') },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          uniform vec3 uColor;
          varying vec2 vUv;
          void main() {
            float distanceFromCenter = length(vUv - 0.5) * 2.0;
            float falloff = pow(max(0.0, 1.0 - distanceFromCenter), 2.4);
            gl_FragColor = vec4(uColor, falloff * 0.32);
          }
        `,
      }),
    );
    glow.position.copy(sun.position).multiplyScalar(1.002);
    glow.lookAt(0, 0, 0);
    this.group.add(glow);

    // Layered cloud banks kept low enough to frame normal gameplay views.
    const rng = makeRng(8841);
    const cloudMat = new THREE.MeshLambertMaterial({ color: '#fff7e8', emissive: '#2b2018', emissiveIntensity: 0.08, fog: false });
    const cloudShadeMat = new THREE.MeshLambertMaterial({ color: '#d8c5b0', emissive: '#231b17', emissiveIntensity: 0.05, fog: false });
    for (let i = 0; i < 12; i++) {
      const cloud = new THREE.Group();
      const puffs = 4 + Math.floor(rng() * 3);
      const width = puffs * 6.4;
      const base = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), cloudShadeMat);
      base.position.set(-1.5, -1.5, 0);
      base.scale.set(width * 0.58, 2.5 + rng() * 1.2, 4.2 + rng() * 2.2);
      cloud.add(base);
      for (let p = 0; p < puffs; p++) {
        const r = 4.5 + rng() * 6.5;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), cloudMat);
        puff.position.set(p * 6.8 - width * 0.48, rng() * 3.2, (rng() - 0.5) * 5.5);
        puff.scale.set(0.9 + rng() * 0.25, 0.48 + rng() * 0.18, 0.8 + rng() * 0.25);
        cloud.add(puff);
      }
      const angle = rng() * Math.PI * 2;
      const dist = 105 + rng() * 90;
      cloud.position.set(Math.cos(angle) * dist, 20 + rng() * 28, Math.sin(angle) * dist);
      cloud.scale.setScalar(0.7 + rng() * 0.35);
      cloud.rotation.y = rng() * 0.3 - 0.15;
      cloud.userData.speed = 0.22 + rng() * 0.42;
      this.clouds.push(cloud);
      this.group.add(cloud);
    }
  }

  update(dt: number): void {
    for (const cloud of this.clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 220) cloud.position.x = -220;
    }
  }
}
