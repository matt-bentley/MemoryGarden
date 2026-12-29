import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeRng, terrainHeight } from '../core/utils';
import { barkGeometry, moteTexture, surface, weatheredRock } from './Surfaces';

function crystal(): THREE.BufferGeometry {
  const geometry = new THREE.LatheGeometry([
    new THREE.Vector2(0.4, -1), new THREE.Vector2(0.97, -0.55), new THREE.Vector2(1, 0.48),
    new THREE.Vector2(0.94, 0.52), new THREE.Vector2(0, 1),
  ], 6).toNonIndexed();
  const points = geometry.attributes.position;
  const colors: number[] = [];
  for (let index = 0; index < points.count; index++) {
    const value = (1.06 + points.getY(index)) * (0.78 + 0.36 * Math.sin(Math.floor(index / 24) * 8));
    colors.push(value * 0.92, value, value * 1.15);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

function leaf(): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(2, 2, 3, 1).rotateX(-Math.PI / 2);
  const points = geometry.attributes.position;
  for (let index = 0; index < points.count; index++) {
    const along = points.getX(index);
    const across = points.getZ(index);
    points.setY(index, 0.69 - along * along + across * 0.24);
    points.setZ(index, across * (1 - along * along));
  }
  geometry.computeVertexNormals();
  return geometry;
}

const shapes = {
  stone: () => new THREE.DodecahedronGeometry(1),
  pebble: () => new THREE.OctahedronGeometry(),
  rock: () => weatheredRock(1),
  trunk: () => barkGeometry(0.73, 1, 1),
  leaf,
  flame: () => new THREE.SphereGeometry(1, 10, 8),
  halo: () => new THREE.PlaneGeometry(),
  post: () => new THREE.CylinderGeometry(0.85, 1, 1, 9),
  cap: () => new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  gem: crystal,
  plank: () => new RoundedBoxGeometry(1, 1, 1, 1, 0.055),
  beam: () => new THREE.BoxGeometry(),
};

function finish(shape: keyof typeof shapes): THREE.Material {
  if (shape === 'halo') {
    const material = new THREE.MeshBasicMaterial({ map: moteTexture(), transparent: true, opacity: 0.67,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
    material.onBeforeCompile = shader => {
      shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
        vec4 mvPosition = modelViewMatrix * instanceMatrix[3];
        mvPosition.xy += position.xy * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz));
        gl_Position = projectionMatrix * mvPosition;
      `);
    };
    return material;
  }
  if (shape === 'flame') return new THREE.MeshBasicMaterial({ fog: false, toneMapped: false });
  if (shape === 'gem') return new THREE.MeshPhongMaterial({ vertexColors: true, specular: '#ddffff', shininess: 18 });
  if (shape === 'leaf') return new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  const material = surface(shape === 'trunk' ? 'bark' : shape === 'plank' || shape === 'beam' ? 'plank' : shape === 'rock' ? 'stone' : 'earth', '#ffffff');
  material.vertexColors = shape === 'rock';
  return material;
}

export class Storybook {
  private batches = new Map<keyof typeof shapes, { matrix: THREE.Matrix4; color: THREE.Color }[]>();
  private part = new THREE.Object3D();

  add(shape: keyof typeof shapes, color: string, x: number, y: number, z: number,
    width: number, height: number, depth: number, tilt = 0, yaw = 0): void {
    this.part.position.set(x, y, z);
    this.part.rotation.set(0, yaw, tilt, 'YXZ');
    this.part.scale.set(width, height, depth);
    this.part.updateMatrix();
    if (!this.batches.has(shape)) this.batches.set(shape, []);
    this.batches.get(shape)!.push({ matrix: this.part.matrix.clone(), color: new THREE.Color(color) });
  }

  mushroom(x: number, y: number, z: number, size: number, color: string): void {
    this.add('post', '#fff1cb', x, y + size * 0.43, z, size * 0.29, size, size * 0.29);
    this.add('cap', color, x, y + size * 0.92, z, size, size * 0.71, size);
    for (let spot = 0; spot < 6; spot++) {
      this.add('stone', '#fff7cd', x + Math.cos(spot * Math.PI / 3) * size * 0.69, y + size * 1.43,
        z + Math.sin(spot * Math.PI / 3) * size * 0.69, size * 0.12, size * 0.075, size * 0.12);
    }
  }

  fern(x: number, y: number, z: number, size: number, tint = '#699538'): void {
    for (let index = 0; index < 10; index++) {
      const angle = index * 2.4 + x;
      const length = size * (0.39 + 0.12 * Math.sin(angle * 5));
      const tilt = 0.24 + index * 0.1;
      const radius = length * Math.cos(tilt);
      this.add('leaf', index % 3 ? tint : '#b2bb4b', x + radius * Math.cos(angle), y + length * Math.sin(tilt),
        z - radius * Math.sin(angle), length, 0.22 * length, 0.27 * length, tilt, angle);
    }
  }

  lantern(x: number, y: number, z: number, size: number, tint = '#ffac42'): void {
    this.add('flame', '#fff4ac', x, y, z, size * 0.26, size * 0.39, size * 0.26);
    this.add('halo', tint, x, y, z, size * 3.9, size * 3.9, 1);
    this.add('post', '#805125', x, y + size * 0.53, z, size * 0.075, size * 0.46, size * 0.075);
    for (const side of [-1, 1]) {
      this.add('post', '#5e3720', x, y + side * size * 0.33, z, size * 0.32, size * 0.09, size * 0.32);
      this.add('post', '#d69b46', x, y + side * size * 0.26, z, size * 0.27, size * 0.045, size * 0.27);
      this.add('post', '#6a3e26', x + side * size * 0.235, y, z, size * 0.022, size * 0.62, size * 0.022);
    }
  }

  flower(x: number, y: number, z: number, size: number, color: string): void {
    this.add('post', '#5d9848', x, y + size, z, size * 0.08, size * 2, size * 0.08);
    for (let petal = 0; petal < 7; petal++) {
      const angle = petal * Math.PI * 2 / 7;
      this.add('leaf', color, x + Math.cos(angle) * size * 0.55, y + size * 2, z - Math.sin(angle) * size * 0.55,
        size * 0.62, size * 0.16, size * 0.28, 0.32, angle);
    }
    this.add('stone', '#ffc34e', x, y + size * 2.1, z, size * 0.36, size * 0.26, size * 0.36);
  }

  build(unlit = false, detailDistance?: number): THREE.Group {
    const group = new THREE.Group();
    const close = detailDistance ? new THREE.Group() : group;
    if (detailDistance) {
      const detail = new THREE.LOD();
      detail.addLevel(close, 0);
      detail.addLevel(new THREE.Group(), detailDistance, 0.08);
      group.add(detail);
    }
    const material = unlit ? new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }) : null;
    for (const [shape, parts] of this.batches) {
      const mesh = new THREE.InstancedMesh(shapes[shape](), material ?? finish(shape), parts.length);
      mesh.receiveShadow = !unlit && shape !== 'halo' && shape !== 'flame';
      parts.forEach(({ matrix, color }, index) => {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, color);
      });
      const small = shape === 'leaf' || shape === 'cap' || shape === 'halo' || shape === 'flame' ||
        (shape === 'post' && !this.batches.has('trunk'));
      (small ? close : group).add(mesh);
    }
    return group;
  }
}

export function floatingLights(time: { value: number }, radius: number, count: number, tint: string): THREE.Points {
  const rng = makeRng(574);
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) {
    const angle = rng() * Math.PI * 2;
    const distance = Math.sqrt(rng()) * radius;
    const x = Math.sin(angle) * distance;
    const z = Math.cos(angle) * distance;
    positions.set([x, terrainHeight(x, z) + 0.55 + rng() * 2.3, z], index * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { time, tint: { value: new THREE.Color(tint) } },
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `
      uniform float time;
      varying float glow;
      void main() {
        float phase = position.x * 7.3 + position.z * 1.3 + time;
        vec3 drift = vec3(sin(phase), cos(phase * 1.3) * 0.4, sin(phase * 0.7));
        vec4 view = modelViewMatrix * vec4(position + drift, 1.0);
        glow = (0.7 + 0.3 * sin(phase * 2.0)) * smoothstep(0.4, 2.0, -view.z);
        gl_PointSize = clamp(145.0 / max(0.1, -view.z), 3.0, 36.0);
        gl_Position = projectionMatrix * view;
      }`,
    fragmentShader: `
      uniform vec3 tint;
      varying float glow;
      void main() {
        float radius = length(gl_PointCoord - 0.5) * 2.0;
        float light = 1.0 - smoothstep(0.08, 0.24, radius) + 0.42 * pow(max(0.0, 1.0 - radius), 2.0);
        gl_FragColor = vec4(tint, glow * light);
        #include <colorspace_fragment>
      }`,
  }));
}