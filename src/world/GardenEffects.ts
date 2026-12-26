import * as THREE from 'three';
import { clamp, makeRng, terrainHeight } from '../core/utils';
import type { AudioManager } from '../core/AudioManager';
import type { DogController } from '../dog/DogController';
import type { Particles } from './Particles';
import { Puddle } from './Puddle';

export const beds = [{ x: -1, z: 14 }, { x: 0, z: 21 }];
const piles = [{ x: -19, z: 20 }, { x: -13, z: 2 }];
const puddles = [{ x: 6, z: 11 }, { x: -5, z: 10 }, { x: 23, z: -8 }];
const sprinkler = { x: 23, z: -3 };
const leavesPerPile = 224;
const jets = 3;
const prints = 14;

function blade(leaf: boolean): THREE.BufferGeometry {
  const geometry = new THREE.PlaneGeometry(1, 1, 6, 4);
  const positions = geometry.attributes.position;
  const colors: number[] = [];
  for (let index = 0; index < positions.count; index++) {
    const along = positions.getX(index) + 0.5;
    const across = positions.getY(index) * 2;
    const width = leaf ? Math.sin(Math.PI * along) ** 0.85 : Math.sin(Math.PI * along ** 1.55) ** 0.42;
    const fold = Math.abs(across) * width;
    const rise = leaf ? 0.26 * Math.sin(along * 2.8) + fold * 0.09 : 0.21 * along ** 2 + fold * 0.1;
    positions.setXYZ(index, along, rise, across * width);
    const light = leaf ? 0.58 + along * 0.52 + (across === 0 ? 0.27 : 0) : 0.54 + along * 0.66 - fold * 0.09;
    colors.push(light, light * (leaf ? 1 : 0.78 + 0.22 * along), light * (leaf ? 0.83 : 0.64 + 0.36 * along));
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export class GardenEffects {
  readonly group = new THREE.Group();
  readonly clearings = [
    ...beds.map(spot => ({ ...spot, radius: 3.5 })),
    ...piles.map(spot => ({ ...spot, radius: 2.8 })),
    ...puddles.map(spot => ({ ...spot, radius: 2.1 })),
    { ...sprinkler, radius: 4.9 },
  ];
  private readonly rng = makeRng(2704);
  private readonly petal = blade(false);
  private readonly leaf = blade(true);
  private readonly stem = new THREE.CylinderGeometry(0.007, 0.013, 1, 6);
  private readonly pollen = new THREE.IcosahedronGeometry(1, 1);
  private readonly foliage = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private readonly flowerCore = new THREE.MeshStandardMaterial({ roughness: 0.93 });
  private readonly pools = puddles.map(({ x, z }) => new Puddle(x, z));
  private readonly dummy = new THREE.Object3D();
  private readonly leafPiles = piles.map(spot => ({ ...spot, elapsed: 5, inside: false }));
  private readonly flowers = beds.map(spot => ({ ...spot, group: new THREE.Group(), wobble: 0, inside: false }));
  private readonly leaves = new THREE.InstancedMesh(new THREE.OctahedronGeometry(), new THREE.MeshStandardMaterial(), piles.length * leavesPerPile);
  private readonly drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#bdecff', transparent: true, opacity: 0.83 }), jets * 68);
  private readonly tracks = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 9), new THREE.MeshBasicMaterial({ color: '#654125', transparent: true, opacity: 0.76 }), prints * 5);
  private readonly printTimes = Array<number>(prints).fill(0);
  private readonly lastPrint = new THREE.Vector3();
  private readonly seeds = Array.from({ length: leavesPerPile }, () => ({
    angle: this.rng() * Math.PI * 2, radius: Math.sqrt(this.rng()), spread: this.rng(), size: 0.09 + this.rng() * 0.12,
  }));
  private muddy = 0;
  private wet = false;
  private nextPrint = 0;
  private sprayDelay = 0;
  private rotation = 0;

  constructor() {
    this.group.add(this.leaves, this.drops, this.tracks);
    this.drops.position.set(sprinkler.x, terrainHeight(sprinkler.x, sprinkler.z), sprinkler.z);
    this.drops.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 5);
    this.tracks.frustumCulled = false;
    this.tracks.count = 0;
    const autumn = ['#bf4823', '#ffa428', '#e76f17', '#f9cb42', '#943929'].map(color => new THREE.Color(color));
    for (let index = 0; index < this.leaves.count; index++) this.leaves.setColorAt(index, autumn[index % autumn.length]);
    piles.forEach((_, index) => this.placeLeaves(index));
    for (const patch of this.flowers) {
      patch.group.position.set(patch.x, terrainHeight(patch.x, patch.z) + 0.18, patch.z);
      this.plant(patch.group, 32, 3.1, 1.08);
      this.group.add(patch.group);
    }
    for (const pool of this.pools) this.group.add(pool.water);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 0.36, 12), new THREE.MeshStandardMaterial({ color: '#008e86' }));
    base.position.copy(this.drops.position).y += 0.13;
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 6), new THREE.MeshStandardMaterial({ color: '#ffaf37' }));
    cap.position.y = 0.18;
    base.add(cap);
    this.group.add(base);
  }

  plant(group: THREE.Group, count: number, width: number, depth: number): void {
    const petals = new THREE.InstancedMesh(this.petal, this.foliage, count * 14);
    const leaves = new THREE.InstancedMesh(this.leaf, this.foliage, count * 8);
    const stems = new THREE.InstancedMesh(this.stem, this.flowerCore, count);
    const hearts = new THREE.InstancedMesh(this.pollen, this.flowerCore, count);
    const palette = ['#fffbed', '#efa3ac', '#ffbd33', '#c498dc', '#ed695a'].map(color => new THREE.Color(color));
    const greens = ['#509038', '#658f2e', '#3b762e', '#86a846'].map(color => new THREE.Color(color));
    const columns = Math.ceil(Math.sqrt(count * width / depth));
    const rows = Math.ceil(count / columns);
    const head = new THREE.Quaternion();
    const dummy = this.dummy;
    let petalIndex = 0;
    for (let index = 0; index < count; index++) {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const x = ((column + 0.15 + this.rng() * 0.7) / columns - 0.5) * width;
      const z = ((row + 0.15 + this.rng() * 0.7) / rows - 0.5) * depth;
      const height = 0.27 + this.rng() * 0.28 + 0.1 * Math.cos(x * 3);
      const lean = (this.rng() - 0.5) * 0.17;
      const size = 0.115 + this.rng() * 0.071;
      const variety = (Math.floor(column / 2) + Math.floor(row / 2) + Math.floor(this.rng() * 1.5)) % palette.length;
      const petalCount = [14, 9, 12, 8, 7][variety];
      dummy.position.set(x + lean / 2, height / 2, z);
      dummy.rotation.set(0, 0, -Math.atan2(lean, height));
      dummy.scale.set(1, Math.hypot(lean, height), 1);
      dummy.updateMatrix();
      stems.setMatrixAt(index, dummy.matrix);
      stems.setColorAt(index, greens[index % greens.length]);
      for (let part = 0; part < 8; part++) {
        const level = 0.05 + part * 0.083;
        const length = (0.19 + this.rng() * 0.21) * (1 - level * 0.64);
        dummy.position.set(x + lean * level, height * level, z);
        dummy.rotation.set(0, index + part * 2.4, this.rng() * 0.56, 'YXZ');
        dummy.scale.set(length, length, length * (0.17 + this.rng() * 0.12));
        dummy.updateMatrix();
        leaves.setMatrixAt(index * 8 + part, dummy.matrix);
        leaves.setColorAt(index * 8 + part, greens[(index + part) % greens.length]);
      }
      dummy.position.set(x + lean, height, z);
      dummy.rotation.set(0.24 + this.rng() * 0.62, index * 2.4, 0, 'YXZ');
      head.copy(dummy.quaternion);
      dummy.scale.set(size * 0.34, size * 0.22, size * 0.34);
      dummy.updateMatrix();
      hearts.setMatrixAt(index, dummy.matrix);
      hearts.setColorAt(index, new THREE.Color(variety === 2 ? '#783e14' : '#f4a722'));
      for (let part = 0; part < petalCount; part++) {
        dummy.quaternion.copy(head);
        dummy.rotateY(part * Math.PI * 2 / petalCount);
        dummy.rotateZ(this.rng() * 0.24 - 0.17);
        dummy.scale.set(size * (0.89 + this.rng() * 0.19), size, size * 3.12 / petalCount);
        dummy.updateMatrix();
        petals.setMatrixAt(petalIndex, dummy.matrix);
        petals.setColorAt(petalIndex++, palette[variety]);
      }
    }
    petals.count = petalIndex;
    for (const mesh of [petals, leaves, stems, hearts]) mesh.receiveShadow = true;
    group.add(petals, leaves, stems, hearts);
  }

  private placeLeaves(pileIndex: number): void {
    const pile = this.leafPiles[pileIndex];
    const dummy = this.dummy;
    this.seeds.forEach(({ angle, radius, spread, size }, index) => {
      const flight = clamp(pile.elapsed / (0.9 + spread * 1.18), 0, 1);
      const settle = 1 - THREE.MathUtils.smoothstep(pile.elapsed, 2.3, 4.9);
      const scattered = flight * settle;
      const distance = radius * 1.37 + scattered * (0.76 + spread * 1.54);
      const turn = angle + Math.sin(flight * Math.PI) * 0.72;
      const x = pile.x + Math.cos(turn) * distance;
      const z = pile.z + Math.sin(turn) * distance;
      const lift = 4 * flight * (1 - flight) * (0.7 + spread * 1.92);
      const mound = (1 - scattered) * (1 - radius ** 2) * (0.42 + spread * 0.34);
      dummy.position.set(x, terrainHeight(x, z) + 0.06 + lift + mound, z);
      dummy.rotation.set(spread - 0.5 + lift * 3, angle, radius * 0.62 + lift * 4);
      dummy.scale.set(size, 0.027, size * 0.58);
      dummy.updateMatrix();
      this.leaves.setMatrixAt(pileIndex * leavesPerPile + index, dummy.matrix);
    });
    this.leaves.instanceMatrix.needsUpdate = true;
  }

  private splash(dog: DogController, audio: AudioManager, particles: Particles): void {
    audio.splash(0.84);
    particles.burst(dog.position, { color: '#a6eaff', count: 44, speed: 2.6, size: 0.08, gravity: 7, life: 0.79 });
  }

  private footprints(dt: number, dog: DogController, grounded: boolean): void {
    const { position, heading } = dog;
    this.muddy = Math.max(0, this.muddy - dt);
    if (this.muddy > 0 && grounded && !this.wet && position.distanceToSquared(this.lastPrint) > 0.46) {
      const index = this.nextPrint;
      this.printTimes[index] = 4;
      this.nextPrint = (index + 1) % prints;
      this.lastPrint.copy(position);
      const side = index % 2 ? 0.19 : -0.19;
      for (let part = 0; part < 5; part++) {
        const across = side + (part ? (part - 2.5) * 0.074 : 0);
        const along = part ? 0.17 - Math.abs(part - 2.5) * 0.04 : 0;
        const x = position.x + across * Math.cos(heading) + along * Math.sin(heading);
        const z = position.z - across * Math.sin(heading) + along * Math.cos(heading);
        this.dummy.position.set(x, terrainHeight(x, z) + 0.035, z);
        this.dummy.rotation.set(-Math.PI / 2, 0, heading, 'YXZ');
        this.dummy.scale.set(part ? 0.038 : 0.108, part ? 0.052 : 0.084, 1);
        this.dummy.updateMatrix();
        this.tracks.setMatrixAt(index * 5 + part, this.dummy.matrix);
      }
      this.tracks.count = Math.max(this.tracks.count, (index + 1) * 5);
      this.tracks.instanceMatrix.needsUpdate = true;
    }
    for (let index = 0; index < prints; index++) {
      if (this.printTimes[index] <= 0) continue;
      this.printTimes[index] -= dt;
      if (this.printTimes[index] <= 0) {
        const empty = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let part = 0; part < 5; part++) this.tracks.setMatrixAt(index * 5 + part, empty);
        this.tracks.instanceMatrix.needsUpdate = true;
      }
    }
  }

  private spray(dt: number, dog: DogController, audio: AudioManager, particles: Particles): void {
    this.rotation += dt * 1.54;
    this.sprayDelay -= dt;
    const { x, y, z } = this.drops.position;
    const matrix = new THREE.Matrix4();
    for (let jet = 0; jet < jets; jet++) {
      const angle = this.rotation + jet * Math.PI * 2 / jets;
      const offsetX = 4.1 * Math.cos(angle);
      const offsetZ = 4.1 * Math.sin(angle);
      const slope = terrainHeight(x + offsetX, z + offsetZ) - y;
      for (let index = 0; index < 68; index++) {
        const progress = (index / 68 + this.rotation * 0.81) % 1;
        const radius = 0.02 + 0.018 * Math.sin(index * 79) ** 2;
        const px = offsetX * progress + 0.13 * progress * Math.cos(index * 7);
        const pz = offsetZ * progress + 0.13 * progress * Math.sin(index * 7);
        const py = 0.36 * (1 - progress) + 4.55 * progress * (1 - progress) + slope * progress;
        matrix.makeScale(radius, radius, radius).setPosition(px, py, pz);
        this.drops.setMatrixAt(jet * 68 + index, matrix);
        if (this.sprayDelay <= 0 && Math.hypot(x + px - dog.position.x, z + pz - dog.position.z) < 0.48 &&
          y + py >= dog.position.y && y + py < dog.position.y + 1.35) {
          this.splash(dog, audio, particles);
          this.sprayDelay = 0.52;
        }
      }
    }
    this.drops.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, dog: DogController, audio: AudioManager, particles: Particles): void {
    const { x, y, z } = dog.position;
    const above = y - terrainHeight(x, z);
    this.leafPiles.forEach((pile, index) => {
      const inside = above < 0.5 && Math.hypot(x - pile.x, z - pile.z) < 1.24;
      if (inside && !pile.inside && pile.elapsed > 1.7) {
        pile.elapsed = 0;
        audio.rustle();
      }
      pile.inside = inside;
      if (pile.elapsed < 5) {
        pile.elapsed += dt;
        this.placeLeaves(index);
      }
    });
    for (const bed of this.flowers) {
      const inside = above < 0.71 && Math.abs(x - bed.x) < 1.86 && Math.abs(z - bed.z) < 0.87;
      if (inside && !bed.inside) {
        bed.wobble = 1;
        audio.rustle();
        for (const color of ['#fff4b1', '#ff97bd']) particles.burst(dog.position, { color, count: 18, speed: 1.9, gravity: 3, size: 0.078, life: 1.1 });
      }
      bed.inside = inside;
      bed.wobble = Math.max(0, bed.wobble - dt);
      bed.group.rotation.x = Math.sin(bed.wobble * 17) * bed.wobble * 0.42;
    }
    let wet = false;
    for (const pool of this.pools) {
      if (pool.update(dt, dog.position, above < 0.07)) wet = true;
    }
    if (wet && !this.wet) this.splash(dog, audio, particles);
    if (wet) this.muddy = 2.5;
    this.wet = wet;
    this.footprints(dt, dog, above < 0.07);
    this.spray(dt, dog, audio, particles);
  }
}