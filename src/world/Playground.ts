import * as THREE from 'three';
import { clamp, makeRng, PLAY_HILL, terrainHeight } from '../core/utils';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { barkGeometry, surface } from './Surfaces';
import { LawnToys, ballStart, swing, trampoline } from './LawnToys';
import { GardenEffects, beds } from './GardenEffects';

type Solid = { x: number; z: number; halfWidth: number; halfDepth: number; top: number; round: boolean };
type Piece = { matrix: THREE.Matrix4; color: string };

const tunnel = { x: -19, z: 14, radius: 1.72, halfLength: 1.85, axis: 0.49 };

export class Playground {
  readonly group = new THREE.Group();
  readonly toys = new LawnToys();
  readonly effects = new GardenEffects();
  readonly companionColliders: { x: number; z: number; r: number }[] = [];
  private readonly solids: Solid[] = [];
  private readonly clearings: { x: number; z: number; radius: number }[] = [];
  private readonly rng = makeRng(405);
  private readonly box = new RoundedBoxGeometry(1, 1, 1, 1, 0.026);
  private readonly timber = barkGeometry(0.96, 1, 1);
  private readonly end = new THREE.CylinderGeometry(1, 1, 1, 36);
  private readonly soil = new THREE.BoxGeometry();
  private readonly cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  private readonly tuft = new THREE.IcosahedronGeometry(1, 1);
  private readonly batches = new Map<THREE.BufferGeometry, Piece[]>();
  private readonly bark = new THREE.Group();
  private readonly cutaway: THREE.Material[] = [];

  constructor() {
    this.group.add(this.toys.group, this.effects.group);
    this.clearings.push(...this.effects.clearings, { x: 17, z: -2, radius: 4.3 });
    this.flowerGarden();
    this.lawn();
    this.log(-19, 6, 0.34);
    this.log(-16, 22, 0.27);
    this.fence(13, 10.5, 0.52);
    this.fence(13, 19, 0.69);
    this.hollowLog();
    this.deck();
    for (const [geometry, pieces] of this.batches) {
      const finish = geometry === this.timber ? 'bark' : geometry === this.end ? 'endgrain'
        : geometry === this.soil || geometry === this.tuft ? 'earth' : 'plank';
      const material = surface(finish, '#ffffff');
      const mesh = new THREE.InstancedMesh(geometry, material, pieces.length);
      pieces.forEach(({ matrix, color }, index) => {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, new THREE.Color(color));
      });
      mesh.castShadow = mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this.batches.clear();
  }

  reserves(x: number, z: number): boolean {
    return this.clearings.some(spot => (x - spot.x) ** 2 + (z - spot.z) ** 2 < spot.radius ** 2);
  }

  private piece(geometry: THREE.BufferGeometry, color: string, x: number, y: number, z: number,
    width: number, height: number, depth: number, tilt = 0, yaw = 0): void {
    const matrix = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, yaw, tilt));
    matrix.scale(new THREE.Vector3(width, height, depth)).setPosition(x, y, z);
    if (!this.batches.has(geometry)) this.batches.set(geometry, []);
    this.batches.get(geometry)!.push({ matrix, color });
  }

  private solid(x: number, z: number, halfWidth: number, halfDepth: number, top: number, round = false): void {
    this.solids.push({ x, z, halfWidth, halfDepth, top, round });
    const radius = Math.max(0.28, Math.min(halfWidth, halfDepth));
    const count = Math.ceil(Math.max(halfWidth, halfDepth) / radius);
    for (let index = 0; index < count; index++) {
      const offset = (index * 2 + 1) / count - 1;
      this.companionColliders.push({ x: x + (halfWidth > halfDepth ? offset * halfWidth : 0),
        z: z + (halfDepth > halfWidth ? offset * halfDepth : 0), r: radius });
    }
  }

  resolve(x: number, z: number, feet: number, radius: number) {
    let floor = terrainHeight(x, z);
    const distance = Math.abs(x - tunnel.x);
    const axis = terrainHeight(tunnel.x, tunnel.z) + tunnel.axis;
    const inside = distance < tunnel.radius && Math.abs(z - tunnel.z) < tunnel.halfLength;
    const roof = axis + Math.sqrt(Math.max(0, tunnel.radius ** 2 - distance ** 2));
    const above = inside && feet >= Math.max(axis + 0.74, roof - 0.22);
    if (above) floor = Math.max(floor, roof);
    for (const solid of this.solids) {
      const dx = x - solid.x;
      const dz = z - solid.z;
      const gapX = solid.round ? dx : dx - clamp(dx, -solid.halfWidth, solid.halfWidth);
      const gapZ = solid.round ? dz : dz - clamp(dz, -solid.halfDepth, solid.halfDepth);
      const gap = Math.hypot(gapX, gapZ);
      const edge = solid.round ? solid.halfWidth : 0;
      if (gap >= edge + radius) continue;
      if (feet >= solid.top - 0.09) {
        if (gap <= edge + radius * 0.52) floor = Math.max(floor, solid.top);
      } else if (gap > 0.0001) {
        x += gapX * ((edge + radius) / gap - 1);
        z += gapZ * ((edge + radius) / gap - 1);
      } else if (solid.halfWidth - Math.abs(dx) < solid.halfDepth - Math.abs(dz)) {
        x = solid.x + Math.sign(dx || 1) * (solid.halfWidth + radius);
      } else {
        z = solid.z + Math.sign(dz || 1) * (solid.halfDepth + radius);
      }
    }
    return { x, z, floor, underLog: inside && !above };
  }

  updateCamera(position: THREE.Vector3, camera: THREE.Camera): void {
    const sight = camera.position.clone().sub(position);
    const along = clamp(((tunnel.x - position.x) * sight.x + (tunnel.z - position.z) * sight.z) /
      Math.max(0.001, sight.x ** 2 + sight.z ** 2), 0, 1);
    const nearest = sight.multiplyScalar(along).add(position);
    const blocked = Math.abs(nearest.x - tunnel.x) < 1.85 && Math.abs(nearest.z - tunnel.z) < 2.05 &&
      nearest.y < this.bark.position.y + tunnel.radius - 0.04;
    for (const material of this.cutaway) material.opacity = blocked ? 0.19 : 1;
  }

  private moss(x: number, y: number, z: number): void {
    for (let index = 0; index < 12; index++) {
      this.piece(this.tuft, index % 2 ? '#819d39' : '#537b36', x + this.rng() * 1.2, y, z + this.rng() * 0.22,
        0.23, 0.07 + this.rng() * 0.07, 0.17, this.rng() * 0.3);
    }
    for (let index = 0; index < 3; index++) {
      const stem = x + index * 0.16;
      const height = 0.16 + this.rng() * 0.13;
      this.piece(this.cylinder, '#fff0ca', stem, y + height / 2, z, 0.036, height, 0.036);
      this.piece(this.tuft, '#d65430', stem, y + height, z, 0.115, 0.085, 0.115);
      this.piece(this.tuft, '#fff5db', stem, y + height + 0.06, z + 0.022, 0.032, 0.02, 0.032);
    }
  }

  private log(x: number, z: number, radius: number): void {
    this.clearings.push({ x, z, radius: 3.9 });
    const center = terrainHeight(x, z) + radius * 0.85;
    this.solid(x, z, 1.8, radius, center + radius);
    this.piece(this.timber, '#a47750', x, center, z, radius, 3.6, radius, Math.PI / 2);
    for (const side of [-1, 1]) {
      const ring = radius * (side < 0 ? 0.82 : 0.86);
      this.piece(this.end, '#efbc81', x + side * 1.8, center, z, ring, 0.012, ring, Math.PI / 2);
      const knot = x + side * 0.72;
      this.piece(this.timber, '#94643f', knot, center + radius * 0.52, z + side * radius * 0.85, 0.115, 0.43, 0.108, 0.85, side * 1.24);
      this.piece(this.end, '#d7a66c', knot - 0.053, center + radius * 0.52 + 0.143, z + side * (radius * 0.85 + 0.154), 0.084, 0.014, 0.084, 0.85, side * 1.24);
    }
    this.moss(x - 1.46, center + radius - 0.03, z - 0.11);
  }

  private fence(x: number, z: number, height: number): void {
    this.clearings.push({ x, z, radius: 3.6 });
    const base = terrainHeight(x, z);
    this.solid(x, z, 1.84, 0.11, base + height);
    for (const side of [-1, 1]) {
      const patch = new THREE.Group();
      patch.position.set(x + side * 1.9, terrainHeight(x + side * 1.9, z), z);
      this.effects.plant(patch, 9, 0.72, 0.86);
      this.group.add(patch);
      this.piece(this.box, '#ae7547', x + side * 1.72, base + height / 2 - 0.07, z, 0.2, height + 0.5, 0.2, side * 0.09);
      this.piece(this.box, '#ffdfaa', x + side * 1.68, base + height + 0.16, z, 0.23, 0.085, 0.23, side * 0.09);
    }
    for (const level of [0.35, 1]) {
      this.piece(this.box, '#dca76b', x, base + height * level - 0.07, z, 3.58, 0.14, 0.12, level === 1 ? -0.02 : 0.03);
    }
  }

  private flowerGarden(): void {
    for (const { x, z } of beds) {
      const base = terrainHeight(x, z);
      this.solid(x, z, 1.7, 0.7, base + 0.24);
      this.piece(this.soil, '#755038', x, base - 0.06, z, 3.4, 0.48, 1.4);
      for (let index = 0; index < 135; index++) {
        const size = 0.025 + this.rng() * 0.058;
        this.piece(this.tuft, index % 3 ? '#694029' : '#9c714a', x + this.rng() * 3.18 - 1.59, base + 0.172,
          z + this.rng() * 1.22 - 0.61, size, size * 0.63, size * 0.72, this.rng());
      }
      for (const side of [-1, 1]) {
        this.piece(this.box, '#c8894c', x, base, z + side * 0.7, 3.52, 0.48, 0.1);
        this.piece(this.box, '#ab703f', x + side * 1.7, base, z, 0.1, 0.48, 1.4);
      }
    }
    const x = -4.8, z = 18;
    const base = terrainHeight(x, z);
    this.clearings.push({ x, z, radius: 2.1 });
    this.solid(x, z, 0.92, 0.46, base + 0.74);
    this.piece(this.cylinder, '#49392b', x + 0.77, base + 0.27, z, 0.28, 0.15, 0.28, Math.PI / 2, Math.PI / 2);
    this.piece(this.box, '#39796a', x, base + 0.56, z, 1.44, 0.39, 0.86, -0.12);
    for (const side of [-1, 1]) {
      this.piece(this.box, '#986338', x - 0.21, base + 0.46, z + side * 0.3, 2.19, 0.095, 0.105, -0.21);
      this.piece(this.box, '#39796a', x - 0.46, base + 0.21, z + side * 0.3, 0.09, 0.62, 0.09, 0.17);
    }
    const flowers = new THREE.Group();
    flowers.position.set(x, base + 0.7, z);
    this.effects.plant(flowers, 12, 1.18, 0.62);
    this.group.add(flowers);
  }

  private hollowLog(): void {
    const { x, z, radius, halfLength } = tunnel;
    this.clearings.push({ x, z, radius: 4.6 }, { x: x + 4, z, radius: 2.8 });
    const center = terrainHeight(x, z) + tunnel.axis;
    this.bark.position.set(x, center, z);
    this.group.add(this.bark);
    const arch = new THREE.Shape();
    arch.moveTo(radius, -0.95);
    arch.lineTo(radius, 0);
    arch.absarc(0, 0, radius, 0, Math.PI, false);
    arch.lineTo(-radius, -0.95);
    arch.lineTo(-1.39, -0.95);
    arch.absarc(0, 0, 1.39, Math.PI, 0, true);
    arch.lineTo(1.39, -0.95);
    const shape = new THREE.ExtrudeGeometry(arch, { depth: halfLength * 2, bevelEnabled: false, curveSegments: 28 });
    const points = shape.attributes.position;
    for (let index = 0; index < points.count; index++) {
      const px = points.getX(index), py = points.getY(index), pz = points.getZ(index);
      const angle = Math.atan2(py, px);
      if (Math.abs(shape.attributes.normal.getZ(index)) > 0.9) {
        shape.attributes.uv.setXY(index, 0.5 + px / (2 * radius), 0.5 + py / (2 * radius));
      } else {
        shape.attributes.uv.setXY(index, (angle + (angle < -1 ? Math.PI * 2 : 0)) * 0.8, pz / (2 * halfLength));
      }
      if (Math.hypot(px, py) > 1.68) {
        const bulge = 1 + 0.03 * Math.sin(angle * 15) + 0.014 * Math.cos(angle * 29 + pz);
        points.setXYZ(index, px * bulge, py * bulge, pz);
      }
    }
    shape.computeVertexNormals();
    const shell = new THREE.Mesh(shape, [surface('endgrain', '#e4b77e'), surface('bark', '#a67951')]);
    shell.position.z = -halfLength;
    shell.castShadow = shell.receiveShadow = true;
    this.bark.add(shell);
    this.cutaway.push(...shell.material);
    const moss = new THREE.InstancedMesh(this.tuft, new THREE.MeshStandardMaterial({ color: '#72913c' }), 22);
    for (let index = 0; index < moss.count; index++) {
      const angle = this.rng() * 0.85 - 0.42;
      const matrix = new THREE.Matrix4().makeRotationZ(angle).scale(new THREE.Vector3(0.29, 0.11, 0.27));
      moss.setMatrixAt(index, matrix.setPosition(-Math.sin(angle) * radius, Math.cos(angle) * radius, this.rng() * 2.9 - 1.45));
    }
    this.bark.add(moss);
    this.cutaway.push(moss.material);
    for (const material of this.cutaway) material.transparent = true;
    for (const side of [-1, 1]) this.solid(x + side * 1.55, z, 0.18, halfLength, center + 0.77);
    for (const [offset, height] of [[4.3, 0.74], [2.6, 1.48]]) {
      const top = center - tunnel.axis + height;
      this.solid(x + offset, z, 0.78, 0.78, top, true);
      this.piece(this.timber, '#a67752', x + offset, top - 1, z, 0.78, 2, 0.78);
      this.piece(this.end, '#ebbf88', x + offset, top, z, 0.65, 0.022, 0.65, 0, height * 2);
    }
  }

  private lawn(): void {
    this.clearings.push(swing, ballStart, { ...trampoline, radius: 3.5 });
    const { x, z, radius, height } = trampoline;
    const top = terrainHeight(x, z) + height;
    this.solid(x, z, radius, radius, top, true);
    for (let index = 0; index < 12; index++) {
      const angle = index * Math.PI / 6;
      this.piece(this.cylinder, '#436365', x + 1.53 * Math.cos(angle), top - 0.33, z + 1.53 * Math.sin(angle), 0.07, 0.58, 0.07);
    }
    const beam = terrainHeight(swing.x, swing.z) + 4.48;
    this.piece(this.cylinder, '#ad6c38', swing.x, beam, swing.z, 0.16, 5.3, 0.16, Math.PI / 2);
    for (const side of [-1, 1]) {
      const post = swing.x + side * 2.18;
      this.solid(post, swing.z, 0.19, 0.19, beam, true);
      this.piece(this.timber, '#b88a5f', post, beam - 2.34, swing.z, 0.19, 5, 0.19);
      for (let knot = 0; knot < 4; knot++) this.piece(this.cylinder, '#f0d699', post, beam - 0.22 - knot * 0.055, swing.z, 0.21, 0.045, 0.21);
    }
  }

  private deck(): void {
    const { x, z, radius } = PLAY_HILL;
    this.clearings.push({ x, z, radius });
    const top = terrainHeight(x, z) + 0.38;
    this.solid(x, z + 1, 1.76, 1.6, top);
    for (let index = 0; index < 10; index++) {
      this.piece(this.box, index % 2 ? '#d69a5c' : '#e5b276', x, top - 0.08, z - 0.44 + index * 0.32, 3.52, 0.16, 0.3);
    }
    for (const side of [-1, 1]) {
      this.piece(this.box, '#98643f', x + side * 1.45, top - 0.24, z + 1, 0.21, 0.21, 3.23);
      for (const along of [0, 2.36]) this.piece(this.cylinder, '#845739', x + side * 1.45, top - 0.94, z + along, 0.14, 1.8, 0.14);
    }
  }
}