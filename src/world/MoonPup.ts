import * as THREE from 'three';
import { damp, dampAngle, terrainHeight } from '../core/utils';
import { Dog } from '../dog/Dog';
import { DogAnimator } from '../dog/DogAnimator';
import { defaultDogConfig, resolveDogProfile, type DogBreedId } from '../dog/DogConfig';
import { moteTexture } from './Surfaces';

function moonCoat(): THREE.MeshLambertMaterial {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, toneMapped: false });
  material.onBeforeCompile = shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.4);
      float moon = 0.5 + 0.5 * dot(normal, normalize(vec3(-0.5, 0.85, 0.4)));
      outgoingLight = diffuseColor.rgb * mix(vec3(0.19, 0.24, 0.52), vec3(0.96, 1.06, 1.12), moon * moon);
      outgoingLight += vec3(0.42, 0.88, 1.0) * rim;
      #include <opaque_fragment>
    `);
  };
  return material;
}

function moonCrest(): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const context = canvas.getContext('2d')!;
  const gold = context.createLinearGradient(36, 30, 80, 98);
  gold.addColorStop(0, '#fffce3');
  gold.addColorStop(0.62, '#ffe492');
  gold.addColorStop(1, '#ffae39');
  context.fillStyle = gold;
  context.shadowColor = '#ffb237';
  context.shadowBlur = 12;
  context.beginPath();
  context.moveTo(68, 20);
  context.bezierCurveTo(1, 29, 19, 128, 87, 100);
  context.quadraticCurveTo(99, 95, 104, 78);
  context.bezierCurveTo(62, 101, 28, 48, 68, 20);
  context.fill();
  context.beginPath();
  context.moveTo(86, 29);
  context.quadraticCurveTo(89, 48, 103, 50);
  context.quadraticCurveTo(89, 52, 86, 71);
  context.quadraticCurveTo(83, 52, 69, 50);
  context.quadraticCurveTo(83, 48, 86, 29);
  context.fill();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
}

function stardust() {
  const positions = Array.from({ length: 24 }, (_, index) => {
    const angle = index * 2.4;
    return new THREE.Vector3(index / 24, Math.sin(angle), Math.cos(angle));
  });
  const geometry = new THREE.BufferGeometry().setFromPoints(positions);
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(-1, 1, 0), 2.6);
  return new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, speed: { value: 0 } },
    blending: THREE.AdditiveBlending, transparent: true, depthWrite: false,
    vertexShader: `
      uniform float time, speed;
      varying float twinkle;
      varying vec3 tint;
      void main() {
        float age = fract(position.x + time * 0.72);
        float angle = position.x * 43.0 + time * 2.0;
        vec3 offset = vec3(0.25 - age * (1.55 + speed * 2.0),
          0.62 + age * 0.93 + position.y * 0.31, position.z * 0.72 + 0.14 * sin(angle));
        vec4 view = modelViewMatrix * vec4(offset, 1.0);
        twinkle = sin(age * 3.14159) * (0.62 + 0.38 * cos(angle * 2.0));
        tint = mix(vec3(0.35, 0.93, 1.0), vec3(1.0, 0.77, 0.26), step(0.44, position.y));
        gl_PointSize = clamp(66.0 * twinkle / max(0.1, -view.z), 1.0, 24.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      varying float twinkle;
      varying vec3 tint;
      void main() {
        vec2 dist = abs(gl_PointCoord * 2.0 - 1.0);
        float star = 1.0 - smoothstep(0.36, 1.0, sqrt(dist.x) + sqrt(dist.y));
        float halo = 1.0 - smoothstep(0.0, 1.0, length(dist));
        gl_FragColor = vec4(tint, twinkle * (star + 0.35 * halo * halo));
        #include <colorspace_fragment>
      }`,
  }));
}

export class MoonPup {
  readonly group: THREE.Group;
  private readonly animator: DogAnimator;
  private readonly crest = moonCrest();
  private readonly trail = stardust();
  private readonly glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: moteTexture(), color: '#5bdfff', blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.46,
  }));
  private readonly route = [[3.6, 10.6], [3, 14], [0, 16], [-4, 14], [-6, 10]];
  private next = 0;
  private phase = 0;

  constructor(breed: DogBreedId) {
    const profile = resolveDogProfile(defaultDogConfig(breed));
    profile.colors = {
      body: '#56afff', accent: '#5851b8', marking: '#e3faff', paws: '#a1efff', collar: '#ffc04a', nose: '#17204a',
    };
    profile.scale *= 0.79;
    const dog = new Dog(profile, 0);
    dog.model.traverse(part => {
      if (!(part instanceof THREE.SkinnedMesh)) return;
      part.castShadow = false;
      const name = part.material.name;
      if (name === 'Apricot and cream') part.material = moonCoat();
      if (name === 'Cherry leather') part.material.emissive.set('#c57912');
      if (name === 'Gold' || name === 'Catchlight') {
        part.material = new THREE.MeshBasicMaterial({ color: name === 'Gold' ? '#ffdf74' : '#ffffff', toneMapped: false });
      }
    });
    this.animator = new DogAnimator(dog);
    this.group = dog.group;
    this.glow.position.y = 0.86;
    this.glow.scale.set(3.9, 3.9, 1);
    this.crest.scale.setScalar(0.52);
    this.crest.position.set(0.58, 1.91, 0);
    this.group.add(this.glow, this.crest, this.trail);
    const [startX, startZ] = this.route[0];
    this.group.position.set(startX, terrainHeight(startX, startZ), startZ);
    this.group.rotation.y = 1.9;
  }

  update(dt: number, player: THREE.Vector3): boolean {
    if (this.next === this.route.length) return false;
    const { position, rotation } = this.group;
    const distance = Math.hypot(position.x - player.x, position.z - player.z);
    const [x, z] = this.route[this.next];
    const remaining = Math.hypot(x - position.x, z - position.z);
    const running = remaining > 0.05 && distance < 7;
    const bearing = running ? Math.atan2(position.z - z, x - position.x) : Math.atan2(position.z - player.z, player.x - position.x);
    if (running) {
      const step = Math.min(1, 4.8 * dt / remaining);
      position.x += (x - position.x) * step;
      position.z += (z - position.z) * step;
    } else if (remaining <= 0.05 && distance < 2.6) {
      this.next++;
      if (this.next === this.route.length) {
        this.group.visible = false;
        return true;
      }
    }
    rotation.y = dampAngle(rotation.y, bearing, 7, dt);
    this.phase += dt;
    const { time, speed } = this.trail.material.uniforms;
    time.value = this.phase;
    speed.value = damp(speed.value, running ? 1 : 0, 5, dt);
    this.glow.material.opacity = 0.48 + 0.09 * Math.sin(this.phase * 2.6);
    this.crest.position.y = 1.91 + 0.065 * Math.sin(this.phase * 2.6);
    this.crest.material.rotation = 0.14 * Math.sin(this.phase * 1.7);
    position.y = terrainHeight(position.x, position.z);
    if (!running && distance < 5) this.animator.wagBoost = 0.86;
    this.animator.update(dt, running ? 0.92 : 0, 0, 0.7 + 0.3 * Math.sin(this.phase * 2));
    return false;
  }
}