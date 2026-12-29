import * as THREE from 'three';
import { CirclePlayBoundary, UnionPlayBoundary, type PlayBoundary } from '../core/PlayBoundary';
import { makeRng, terrainHeight } from '../core/utils';
import { cascade, type Adventure } from './Adventures';
import { Particles } from './Particles';
import { doorway } from './Doorway';
import { surface } from './Surfaces';
import { floatingLights, Storybook } from './Storybook';

const pathX = (z: number) => 2.6 * Math.sin(z * 0.24);
const jewels = ['#63efed', '#f790c5', '#ffc967', '#93a5ff', '#a0f5af'];
const amber = new THREE.Color('#ff9632');
const islands = [[-5.8, -6], [6, -5], [-9, -1.5], [9, 5], [-9, 6]];

function strand(art: Storybook, from: THREE.Vector3, to: THREE.Vector3, sag: number, lights: boolean): void {
  const segments = 18;
  const span = from.distanceTo(to) / segments;
  const yaw = Math.atan2(from.z - to.z, to.x - from.x);
  for (let index = 0; index < segments; index++) {
    const fraction = (index + 0.5) / segments;
    const point = from.clone().lerp(to, fraction);
    point.y -= sag * Math.sin(fraction * Math.PI);
    const tilt = Math.atan2(to.y - from.y - Math.PI * sag * Math.cos(fraction * Math.PI), span * segments);
    art.add('post', '#563821', point.x, point.y, point.z, 0.024, span / Math.cos(tilt) + 0.04, 0.024, tilt - Math.PI / 2, yaw);
    if (!lights || index % 2) continue;
    art.add('flame', '#ffed99', point.x, point.y - 0.08, point.z, 0.066, 0.095, 0.066);
    art.add('halo', '#ffb62b', point.x, point.y - 0.08, point.z, 1.12, 1.12, 1);
  }
}

export class AdventureScene {
  readonly scene = new THREE.Scene();
  readonly boundary: PlayBoundary;
  readonly spawn: THREE.Vector3;
  readonly exit: THREE.Vector3;
  readonly colliders: { x: number; z: number; r: number }[] = [];
  private readonly time = { value: 0 };
  private readonly targets: THREE.Group[] = [];
  private readonly particles = new Particles();
  private readonly focus = new THREE.Vector3();
  private readonly hint = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), new THREE.MeshBasicMaterial({ color: '#ffeb8b' }));
  private hintTime = 0;
  private count = 0;

  readonly area: Adventure;

  constructor(area: Adventure) {
    this.area = area;
    const forest = area.id === 'tree';
    const tunnel = area.id === 'tunnel';
    const haze = forest ? '#ffe9aa' : tunnel ? '#392032' : '#15567a';
    this.scene.background = new THREE.Color(haze);
    this.scene.fog = new THREE.FogExp2(haze, forest ? 0.031 : tunnel ? 0.045 : 0.038);
    const key = new THREE.DirectionalLight(forest ? '#ffe2ab' : tunnel ? '#ffbf7c' : '#9ff7ff', forest ? 3.2 : 1.95);
    key.position.set(-5, 7, 4);
    if (!forest && !tunnel) {
      const bounce = new THREE.DirectionalLight('#a1eafa', 1.26);
      bounce.position.set(3, 1, -6);
      this.scene.add(bounce);
    }
    const fill = new THREE.HemisphereLight(forest ? '#fffbe5' : tunnel ? '#b6bbee' : '#b3cbff', forest ? '#94a646' : '#774a65', forest ? 1.24 : 0.89);
    this.scene.add(key, fill);
    this.spawn = tunnel ? new THREE.Vector3(pathX(-18), 0, -18) : new THREE.Vector3(0, 0, -7.1);
    this.exit = tunnel ? new THREE.Vector3(pathX(22), 0, 22) : new THREE.Vector3(0, 0, 11);
    this.exit.y = terrainHeight(this.exit.x, this.exit.z);
    this.boundary = tunnel ? new UnionPlayBoundary(...Array.from({ length: 11 }, (_, index) => {
      const centre = index * 4 - 20;
      return new CirclePlayBoundary(3.55, pathX(centre), centre);
    })) : new CirclePlayBoundary(12);
    this.floor();
    if (tunnel) this.burrows();
    else this.grove(forest);
    const gate = new THREE.Group();
    const frame = new Storybook();
    doorway(gate, frame, 'garden', 0);
    gate.add(frame.build());
    gate.position.copy(this.exit);
    gate.rotation.y = Math.PI;
    this.scene.add(gate);
    this.scene.add(floatingLights(this.time, 20, 155, forest ? '#fff285' : tunnel ? '#ffa746' : '#78faff'));
    const spots = tunnel ? [[1.85, -12], [-2, -5], [2, 3], [-1.85, 10], [1.85, 18]] : [[1.55, -3], [-6, 1], [6, 1], [-3, 8], [4, 7]];
    spots.forEach(([x, z], index) => {
      const art = new Storybook();
      if (forest) {
        art.add('flame', '#ffca36', 0, 0, 0, 0.22, 0.31, 0.22);
        art.add('halo', '#ffae13', 0, 0, 0, 2.34, 2.34, 1);
        for (let leaf = 0; leaf < 5; leaf++) {
          const angle = leaf * Math.PI * 0.4;
          art.add('leaf', leaf % 2 ? '#feefa3' : '#fffcdb', Math.cos(angle) * 0.31, 0.34, -Math.sin(angle) * 0.31, 0.37, 0.12, 0.15, 0.5, angle);
        }
      } else if (tunnel) {
        art.add('rock', '#b76a37', 0, 0, 0, 0.88, 0.46, 0.82);
        for (let pebble = 0; pebble < 28; pebble++) {
          const angle = pebble * 2.4;
          const radius = 0.54 + Math.sin(pebble) * 0.19;
          art.add('stone', '#c88147', radius * Math.sin(angle), 0.41 - radius * 0.39, radius * Math.cos(angle), 0.18, 0.13, 0.18);
        }
        for (const side of [-1, 1]) art.add('plank', '#ffe09e', 0, 0.436, 0, 0.87, 0.066, 0.14, 0, 0.8 * side);
        art.add('halo', '#ffbc36', 0, 0.56, 0, 1.95, 1.74, 1);
        art.add('flame', '#ffcd46', 0, 0.93, 0, 0.12, 0.14, 0.12);
      } else {
        for (let shard = 0; shard < 7; shard++) {
          const angle = shard * Math.PI / 3;
          const radius = shard ? 0.48 : 0;
          art.add('gem', jewels[index], radius * Math.sin(angle), shard ? 0.38 : 0.92, radius * Math.cos(angle),
            shard ? 0.21 : 0.48, shard ? 0.65 + Math.sin(shard) * 0.17 : 1.19, shard ? 0.22 : 0.48, shard ? -0.5 : 0, angle - Math.PI / 2);
        }
        art.add('halo', jewels[index], 0, 1.88, 0, 2.7, 2.7, 1);
        art.add('flame', '#ffffff', 0, 2.1, 0, 0.04, 0.048, 0.04);
      }
      const target = art.build();
      const baseX = tunnel ? x + pathX(z) : x;
      target.position.set(baseX, terrainHeight(baseX, z), z);
      this.targets.push(target);
      this.scene.add(target);
    });
    this.hint.visible = false;
    this.scene.add(this.hint, this.particles.group);
  }

  private floor(): void {
    const tunnel = this.area.id === 'tunnel';
    const forest = this.area.id === 'tree';
    const geometry = new THREE.PlaneGeometry(tunnel ? 22 : 40, tunnel ? 58 : 40, 108, 126).rotateX(-Math.PI / 2);
    const vertices = geometry.attributes.position;
    const colors = new Float32Array(vertices.count * 3);
    const rng = makeRng(78);
    const grass = new THREE.Color(forest ? '#609529' : tunnel ? '#492331' : '#162047');
    const path = new THREE.Color(forest ? '#efbf73' : tunnel ? '#ce8650' : '#4c9cbb');
    const tint = new THREE.Color();
    for (let index = 0; index < vertices.count; index++) {
      const x = vertices.getX(index);
      const z = vertices.getZ(index);
      vertices.setY(index, terrainHeight(x, z));
      const distance = tunnel ? Math.abs(x - pathX(z)) : Math.min(Math.abs(Math.hypot(x, z - 2) - 6), Math.abs(x) + Math.max(0, 3 - Math.abs(z)));
      const grain = rng() * 0.54 + 0.25 * Math.sin(x * 3 + z * 1.3);
      tint.copy(grass).lerp(path, 1 - THREE.MathUtils.smoothstep(distance + grain, 0.77, 2.4));
      let light = 0.84 + rng() * 0.29;
      if (tunnel) {
        const pool = Math.pow(Math.cos(z * Math.PI / 6), 4);
        light *= 0.46 + pool * 1.08;
        if (distance > 1.3) tint.lerp(amber, pool * 0.35);
      } else {
        const dapple = Math.sin(x * 2 + Math.sin(z * 3)) * Math.cos(z * 1.76 - x * 0.82);
        light *= forest ? 0.82 + 0.44 * dapple + 0.25 * Math.sin(x + z) : 0.87 + 0.3 * dapple;
        for (const [centreX, centreZ] of islands) {
          light *= 0.23 + 0.77 * THREE.MathUtils.smoothstep((x - centreX) ** 2 + (z - centreZ) ** 2, 0.42, 7);
        }
      }
      tint.multiplyScalar(light).toArray(colors, index * 3);
    }
    const uv = geometry.attributes.uv;
    for (let index = 0; index < uv.count; index++) uv.setXY(index, vertices.getX(index) * 0.23, vertices.getZ(index) * 0.23);
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();
    const material = surface(this.area.id === 'falls' ? 'stone' : 'earth', '#ffffff');
    material.vertexColors = true;
    material.bumpScale = 0.048;
    if (this.area.id === 'falls') {
      material.roughness = 0.32;
      material.onBeforeCompile = shader => {
        shader.uniforms.clock = this.time;
        shader.fragmentShader = 'uniform float clock;\n' + shader.fragmentShader.replace('#include <map_fragment>', `
          #include <map_fragment>
          vec2 pool = vMapUv * 9.0;
          float crest = sin(pool.x + sin(pool.y + clock)) + cos(pool.y + sin(pool.x * 1.3 - clock));
          diffuseColor.rgb += vec3(0.03, 0.28, 0.36) * pow(abs(crest) * 0.5, 8.0);
        `);
      };
    }
    this.scene.add(new THREE.Mesh(geometry, material));
  }

  private grove(forest: boolean): void {
    const rng = makeRng(678);
    const art = new Storybook();
    for (let index = 0; index < 48; index++) {
      const angle = index * Math.PI / 24;
      const x = Math.sin(angle);
      const z = Math.cos(angle);
      const radius = 17 + rng() * 3;
      const height = terrainHeight(x * 14, z * 14);
      if (forest) {
        const trunk = 0.66 + rng() * 1.55;
        art.add('trunk', index % 2 ? '#955630' : '#74442e', x * radius, 5, z * radius, trunk, 17, trunk, rng() * 0.38 - 0.19);
        art.add('rock', '#668831', x * 15.6, height, z * 15.6, 2.1, 1.82, 2.2);
        for (let clump = 0; clump < 7; clump++) {
          const canopy = 11 + rng() * 6;
          const tint = ['#6d8f27', '#9cb93a', '#d7c93b', '#558435'][clump % 4];
          art.add('stone', tint, x * canopy, 6 + rng() * 5, z * canopy, 3.1, 2.1, 3.1);
        }
        for (let vine = 0; vine < 4; vine++) {
          const offset = angle + rng() * 0.14;
          const distance = 11.7 + rng() * 3.2;
          const base = 1.65 + rng() * 3.2;
          const stemX = Math.sin(offset) * distance;
          const stemZ = Math.cos(offset) * distance;
          art.add('post', '#395924', stemX, base + 2.45, stemZ, 0.023, 4.9, 0.023);
          for (let leaf = 0; leaf < 15; leaf++) {
            art.add('leaf', leaf % 2 ? '#8fac32' : '#527f34', stemX + (leaf % 2 ? 0.09 : -0.09), base + leaf * 0.19,
              stemZ, 0.24, 0.06, 0.13, leaf % 2 ? -0.88 : 0.88, -angle + 0.45);
          }
        }
        if (index % 2) art.flower(x * 14, height, z * 14, 0.78 + rng() * 0.97, index % 3 ? '#fffbe8' : '#ff926a');
      } else {
        for (let shelf = 0; shelf < 5; shelf++) {
          const distance = radius - rng() * 2.1;
          art.add('rock', shelf % 2 ? '#45385d' : '#334262', x * distance, shelf * 2.35, z * distance,
            3.6, 1.72 + rng(), 3.2, rng() * 0.45, -angle);
        }
        const overhang = 12 + rng() * 2;
        art.add('rock', '#30294e', x * overhang, 8.4 + rng(), z * overhang, 3.3, 1.8 + rng(), 3.4, rng() - 0.5, angle);
        if (index % 8 === 4) {
          const water = cascade(this.time, 1.4 + rng() * 2, 7.4);
          water.position.set(x * 12.9, height, z * 12.9);
          water.rotation.y = angle + Math.PI;
          this.scene.add(water);
        } else if (index !== 0 && index % 3 === 0) {
          const tint = index % 2 ? '#4fcdde' : '#b675ff';
          for (let shard = -3; shard <= 3; shard++) {
            const offset = angle + shard * 0.047;
            const length = (4 - Math.abs(shard)) * (0.55 + rng() * 0.37);
            art.add('gem', tint, Math.sin(offset) * 13.2, height + length * 0.46, Math.cos(offset) * 13.2,
              0.28 + length * 0.11, length, 0.51, shard * 0.22, angle);
          }
          art.add('halo', tint, x * 12.23, height + 0.78, z * 12.23, 6, 5, 1);
        } else if (rng() > 0.36) {
          art.add('gem', '#373262', x * 12.6, 7.4, z * 12.6, 0.39 + rng(), 1.45 + rng() * 2.53, 0.85, Math.PI + rng() * 0.46 - 0.23, angle);
        }
      }
      if (index !== 0) {
        const edge = 12 + rng() * 0.81;
        art.add('rock', forest ? '#74943f' : '#344f66', x * edge, terrainHeight(x * edge, z * edge), z * edge, 1.47, 0.72 + rng(), 1.14);
        if (forest) art.fern(x * 11.85, terrainHeight(x * 11.85, z * 11.85), z * 11.85, 2.2);
      }
    }
    if (forest) {
      for (let index = 0; index < 8; index++) {
        const anchor = (step: number) => new THREE.Vector3(11 * Math.sin(step * Math.PI / 4), 4.85 + Math.sin(step * Math.PI / 2), 11 * Math.cos(step * Math.PI / 4));
        strand(art, anchor(index), anchor(index + 1), 1.3, true);
      }
      for (const side of [-1, 1]) {
        art.add('trunk', '#67391c', side * 4.8, 3.2, 10.4, 1.45, 12, 1.7, side * 0.28);
        art.lantern(side * 3.2, 3.16, 9.7, 1.04);
        art.add('post', '#583823', side * 3.2, 5.6, 9.7, 0.025, 3.8, 0.025);
      }
    } else {
      art.add('rock', '#242338', 0, 12, 0, 24, 4, 24);
    }
    for (const [x, z] of islands) {
      const y = terrainHeight(x, z);
      this.colliders.push({ x, z, r: 0.78 });
      if (forest) {
        art.mushroom(x, y, z, 1.72 + rng() * 1.16, '#e95233');
        art.mushroom(x + 1, y, z, 0.86, '#ff9743');
        art.fern(x - 0.7, y, z - 0.52, 1.68);
      } else {
        art.add('rock', '#294a67', x, y, z, 1.26, 1.12, 1.18);
        for (const side of [-1, 1]) art.add('gem', '#566295', x + side * 0.3, y + 1, z, 0.41, 1.24, 0.42, -side * 0.34);
      }
    }
    for (let index = 0; index < 1050; index++) {
      const x = rng() * 24 - 12;
      const z = rng() * 24 - 12;
      const height = terrainHeight(x, z);
      if (Math.abs(Math.hypot(x, z - 2) - 6) < 1.32 || Math.abs(x) < 1.18) {
        const size = 0.06 + rng() * 0.13;
        art.add('pebble', forest ? '#ca9f58' : '#446381', x, height, z, size, size * 0.33, size * 0.7, 0, index * 2.4);
      } else if (forest) {
        if (index % 5 === 0) art.flower(x, height, z, 0.1 + rng() * 0.22, index % 3 ? '#fffad9' : '#ff865b');
        else art.fern(x, height - 0.02, z, 0.24 + rng() * 0.35);
      } else {
        const size = 0.075 + rng() ** 3 * 0.24;
        art.add('gem', index % 3 ? '#328a9e' : '#565795', x, height, z, size, size * 1.36, size, rng() - 0.5);
        if (index % 16 === 0) art.add('halo', '#1ce9ff', x, height + 0.15, z, 1.9, 1.4, 1);
      }
    }
    this.scene.add(art.build());
  }

  private burrows(): void {
    const art = new Storybook();
    const rng = makeRng(313);
    const vault = new THREE.PlaneGeometry(1, 1, 40, 108);
    const points = vault.attributes.position;
    const uv = vault.attributes.uv;
    const stone = new THREE.Color();
    const colors = new Float32Array(points.count * 3);
    for (let index = 0; index < points.count; index++) {
      const angle = points.getX(index) * 4.25;
      const z = points.getY(index) * 56;
      const radius = 5.69 + rng() * 0.43 + 0.26 * Math.sin(z * 1.84 + angle * 4);
      const x = pathX(z) + Math.sin(angle) * radius;
      const y = terrainHeight(pathX(z), z) + Math.cos(angle) * radius;
      points.setXYZ(index, x, y, z);
      uv.setXY(index, angle * 1.7, z * 0.29);
      const glow = Math.pow(Math.cos(z * Math.PI / 6), 6);
      stone.set('#724236').lerp(amber, glow * 0.68).multiplyScalar(0.42 + rng() * 0.44).toArray(colors, index * 3);
    }
    vault.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    vault.computeVertexNormals();
    const wall = surface('stone', '#ffffff');
    wall.vertexColors = true;
    wall.side = THREE.DoubleSide;
    wall.bumpScale = 0.086;
    this.scene.add(new THREE.Mesh(vault, wall));
    for (let step = 0; step < 92; step++) {
      const z = step * 0.5 - 23.5;
      const x = pathX(z);
      const yaw = Math.atan2(pathX(z + 0.25) - pathX(z - 0.25), 0.5);
      art.add('beam', step % 3 ? '#825136' : '#a46942', x, terrainHeight(x, z) + 0.006, z, 1.9, 0.095, 0.21, 0, yaw);
      for (const side of [-1, 1]) {
        const railX = x + side * 0.65 * Math.cos(yaw);
        const railZ = z - side * 0.65 * Math.sin(yaw);
        const y = terrainHeight(railX, railZ);
        art.add('beam', '#433540', railX, y + 0.064, railZ, 0.11, 0.128, 0.64, 0, yaw);
        art.add('beam', '#c6ad92', railX, y + 0.134, railZ, 0.098, 0.023, 0.63, 0, yaw);
        art.add('post', '#493226', railX + side * 0.12, y + 0.051, railZ, 0.04, 0.06, 0.04);
      }
    }
    for (let z = -27; z <= 27; z++) {
      const centre = pathX(z);
      const floor = terrainHeight(centre, z);
      for (const side of [-1, 1]) {
        const edge = centre + side * 5.94;
        art.add('rock', z % 2 ? '#754537' : '#81503c', edge, floor + rng() * 2, z, 1.1, 1 + rng() * 1.8, 1.34);
        art.add('rock', '#8e6658', edge - side * 1.23, floor, z, 0.8, rng() + 0.34, 1.07);
        for (let pebble = 0; pebble < 22; pebble++) {
          const x = centre + side * (1.15 + rng() * 3.25);
          const size = 0.036 + rng() ** 4 * 0.23;
          const depth = z + rng();
          art.add('pebble', pebble % 3 ? '#784432' : '#daa262', x, terrainHeight(x, depth), depth, size, size * 0.52, size * 0.93, rng());
        }
        if (z % 6 === 3 || z % 6 === -3) {
          const seam = centre + side * 4.58;
          for (let shard = 0; shard < 11; shard++) {
            art.add('gem', shard % 2 ? '#43c5ca' : '#7e82d8', seam + rng() * 0.32, floor + rng(), z + rng(), 0.13, 0.3 + rng() * 0.78, 0.18, side * rng());
          }
          art.add('halo', '#48bdff', seam - side * 0.43, floor + 0.72, z + 0.45, 3.45, 2.6, 1);
        }
        if (z % 6 !== 0) continue;
        const post = centre + side * 4.58;
        art.add('plank', '#91502e', post, floor + 1.63, z, 0.52, 5.3, 0.54, side * 0.09);
        art.add('plank', '#be844f', post - side * 1.32, floor + 3.32, z, 3.26, 0.36, 0.45, -side * 0.79);
        art.add('plank', '#6e3e29', post - side * 0.52, floor + 3.02, z - 0.31, 1.27, 0.16, 0.24);
        art.lantern(post - side * 0.97, floor + 2.36, z - 0.31, 0.94);
        for (let band = 0; band < 3; band++) {
          const y = floor + 0.54 + band * 1.51;
          const x = post - side * (y - floor - 1.63) * 0.09;
          art.add('beam', '#44333a', x, y, z, 0.56, 0.17, 0.59, side * 0.09);
          art.add('post', '#bf9656', x, y, z - 0.31, 0.061, 0.11, 0.062);
        }
        if (z < 24) {
          const next = pathX(z + 6);
          strand(art, new THREE.Vector3(post - side * 1.32, floor + 3.64, z),
            new THREE.Vector3(next + side * 3.26, terrainHeight(next, z + 6) + 3.64, z + 6), 0.73, side === 1);
        }
      }
      if (z % 6 === 0) art.add('plank', '#82452b', centre, floor + 4.31, z, 10.54, 0.47, 0.6);
      if (Math.abs(z) === 27) art.add('rock', '#805134', centre, floor, z, 9, 10, 2.5);
    }
    this.scene.add(art.build());
  }

  get complete(): boolean { return this.count === this.targets.length; }

  atExit(position: THREE.Vector3): boolean {
    return Math.abs(position.x - this.exit.x) < 1.25 && position.z >= this.exit.z - 0.85;
  }
  get progress(): number { return this.count / this.targets.length; }

  get objective(): string {
    return this.complete ? 'Adventure complete!' : `${this.area.goal} ${this.count}/${this.targets.length}`;
  }

  private nearest(position: THREE.Vector3): THREE.Group | undefined {
    let nearest: THREE.Group | undefined;
    let best = Infinity;
    for (const target of this.targets) {
      if (!target.visible) continue;
      const distance = target.position.distanceToSquared(position);
      if (distance < best) {
        nearest = target;
        best = distance;
      }
    }
    return nearest;
  }

  act(action: string, position: THREE.Vector3): boolean {
    if (action === 'sniff') this.hintTime = 6;
    const required = this.area.id === 'tree' ? 'catch' : this.area.id === 'falls' ? 'bark' : 'dig';
    if (action !== required) return false;
    const target = this.nearest(position);
    if (!target) return false;
    const reach = action === 'catch' ? 1.55 : action === 'dig' ? 2.2 : 3.5;
    if (target.position.distanceToSquared(position) > reach * reach) return false;
    target.visible = false;
    this.count++;
    this.particles.burst(target.position, {
      color: action === 'bark' ? jewels[this.targets.indexOf(target)] : '#ffe58a',
      count: this.complete ? 48 : 22, speed: 3.2, size: 0.13, gravity: 4,
    });
    return true;
  }

  frameCamera(camera: THREE.PerspectiveCamera, position: THREE.Vector3): void {
    const offsetX = camera.position.x - position.x;
    const offsetZ = camera.position.z - position.z;
    const steps = Math.ceil(Math.hypot(offsetX, offsetZ) / 0.28);
    for (let step = 1; step <= steps; step++) {
      const x = position.x + offsetX * step / steps;
      const z = position.z + offsetZ * step / steps;
      const blocked = this.area.id === 'tunnel'
        ? Math.abs(x - pathX(z)) > 4.05 || Math.abs(z) > 24.3
        : x * x + z * z > 12.7 ** 2 || this.colliders.some(prop => (x - prop.x) ** 2 + (z - prop.z) ** 2 < 1.25 ** 2);
      if (!blocked) continue;
      const fraction = Math.max(0.06, (step - 1) / steps);
      camera.position.x = position.x + offsetX * fraction;
      camera.position.z = position.z + offsetZ * fraction;
      camera.position.y = Math.max(camera.position.y, position.y + 3.6 * (1 - fraction));
      camera.lookAt(this.focus.copy(position).addScaledVector(camera.up, 0.7 + fraction * 0.58));
      return;
    }
  }

  update(dt: number, position: THREE.Vector3): boolean {
    this.particles.update(dt);
    const now = this.time.value += dt;
    if (this.area.id === 'tree') {
      this.targets.forEach((target, index) => {
        const angle = now * 0.33 + index * 2 * Math.PI / this.targets.length;
        const x = Math.sin(angle) * 6;
        const z = 2 - Math.cos(angle) * 6;
        target.position.set(x, terrainHeight(x, z) + 0.77 + 0.22 * Math.sin(now * 3 + index), z);
        target.rotation.y = now * 1.6;
      });
    }
    this.hintTime -= dt;
    const target = this.hintTime > 0 ? this.nearest(position) : undefined;
    this.hint.visible = !!target;
    if (target) {
      this.hint.position.subVectors(target.position, position).clampLength(0, 2.6).add(position);
      this.hint.position.y += 1.7 + Math.sin(now * 5) * 0.15;
      this.hint.rotation.y = now * 2;
    }
    return this.act('catch', position);
  }

  dispose(): void {
    const materials = new Set<THREE.Material>();
    this.scene.traverse(object => {
      if (object instanceof THREE.InstancedMesh) object.dispose();
      if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
        object.geometry.dispose();
        materials.add(object.material);
      }
    });
    for (const material of materials) material.dispose();
  }
}