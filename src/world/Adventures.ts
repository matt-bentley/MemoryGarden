import * as THREE from 'three';
import { terrainHeight, makeRng, PLAY_HILL } from '../core/utils';
import { Storybook, floatingLights } from './Storybook';
import { Canopy } from './Canopy';
import { doorway } from './Doorway';

export const adventures = [
  { id: 'tree', name: 'Hollow Tree', place: 'The far hedge beyond the hill', x: -4, z: -27, goal: 'Catch the wandering seeds' },
  { id: 'falls', name: 'Behind the Waterfall', place: 'Far bank of the pond', x: 14, z: -19.6, goal: 'Bark at the singing crystals' },
  { id: 'tunnel', name: 'Underground Tunnel', place: 'Under the viewing platform', x: PLAY_HILL.x, z: PLAY_HILL.z + 3.6, goal: 'Dig up the lost treasures' },
] as const;

export type Adventure = typeof adventures[number];

export function entranceAt(position: THREE.Vector3): Adventure | undefined {
  return adventures.find(area => {
    const depth = position.z - area.z;
    return depth > 0.85 && depth <= 2.05 && Math.abs(position.x - area.x) < 1.05 &&
      position.y < terrainHeight(area.x, area.z + 1.5) + 0.78;
  });
}

export function buildEntrance(area: Adventure, time: { value: number }): THREE.Group {
  const art = new Storybook();
  const group = new THREE.Group();
  const rng = makeRng(914);
  const falls = area.id === 'falls';
  const tree = area.id === 'tree';
  const ground = terrainHeight(area.x, area.z + 1.5);
  if (area.id === 'tunnel') group.scale.y = 0.8;
  doorway(group, art, area.id, 1.54);
  if (tree) {
    art.add('trunk', '#92603a', 0, 3.3, -0.55, 2.56, 8.6, 1.8, -0.065);
    const leaves = new Canopy(13, 38);
    const branch = new THREE.Object3D();
    for (let index = 0; index < 13; index++) {
      const angle = index * 2.4;
      const radius = 1.5 + rng() * 2.3;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const y = 6.5 + rng() * 2.3 - radius * 0.5;
      const color = ['#8cb449', '#699840', '#bac852', '#58873c'][index % 4];
      art.add('trunk', '#82522c', x * 0.66, y - 1.45, z * 0.66, 0.48, 4.4, 0.49, -0.95, -angle);
      art.add('stone', color, x, y, z, 2.25, 1.78, 2.4);
      branch.position.set(x, y, z);
      leaves.addCrown(branch, color, 2.65);
    }
    group.add(leaves);
    for (const side of [-1, 1]) {
      for (let index = 0; index < 5; index++) {
        const yaw = -side * (0.21 + index * 0.28);
        art.add('trunk', '#98623c', side * (1.5 + rng()), 0.46, index * 0.62 - 0.95, 0.6, 3.5, 0.64, -side * 2.08, yaw);
      }
      art.add('trunk', '#835029', side * 1.65, 1.84, 1.13, 0.55, 4.7, 0.46, side * 0.2);
      for (let shelf = 0; shelf < 6; shelf++) {
        const height = 1.86 + shelf * 0.32;
        const size = 0.16 + rng() * 0.24;
        art.add('cap', '#d47a32', side * (1.71 - shelf * 0.11), height, 1.56, size, size * 0.42, size);
      }
    }
    for (let index = 0; index < 24; index++) {
      const x = rng() * 6 - 3;
      const y = 3.04 + x * x * 0.11 + rng() * 0.24;
      art.add('post', '#4b5427', x, y + 1.28, 1.78, 0.014, 2.6, 0.014);
      for (let leaf = 0; leaf < 9; leaf++) art.add('leaf', leaf % 2 ? '#5c8a38' : '#86ad42',
        x + (leaf % 2 ? 0.07 : -0.07), y + leaf * 0.14, 1.8, 0.16, 0.05, 0.1, leaf % 2 ? -0.88 : 0.88, 0.58);
      if (index % 3 === 0) art.add('flame', '#fff4aa', x, y, 1.78, 0.048, 0.081, 0.048);
    }
  } else {
    for (let index = -5; index <= 5; index++) {
      const height = falls ? 5.2 - Math.abs(index) * 0.62 + rng() : 2.47 - Math.abs(index) * 0.28;
      const x = index * (falls ? 0.94 : 0.72);
      const z = rng() * 0.39 - 0.13;
      art.add('rock', falls ? '#667e81' : '#9e865f', x, height * 0.39, z, 1.37, height * 0.71, 1.25, rng() * 0.23);
      art.add('rock', '#759044', x, height * 0.91, z, 1.22, 0.4, 1.23, -index * 0.055);
      art.fern(x, height * 0.95, z + 0.66, 1.2);
    }
    for (const side of [-1, 1]) {
      for (let index = 0; index < 14; index++) {
        const x = side * (1.99 + rng() * 2.12);
        const size = (falls ? 1.27 : 0.83) * (0.6 + rng() * 0.44);
        art.add('rock', falls ? '#829497' : '#7b7053', x, rng() * size, 0.88 + rng() * 0.67, size, size, size, rng());
      }
      if (falls) {
        const flow = cascade(time, 1.88, side > 0 ? 4.84 : 4.25);
        flow.position.set(side * 2.25, 0, 2.2);
        group.add(flow);
        for (let index = 0; index < 39; index++) {
          art.add('stone', index % 2 ? '#d8fbff' : '#a8e6e3', side * (1.19 + rng() * 2.24), 0.15, 2.1 + rng() * 0.65,
            0.12 + rng() * 0.3, 0.09 + rng() * 0.17, 0.34);
        }
      } else {
        art.add('plank', '#704329', side * 1.63, 1.07, 1.38, 0.24, 2.61, 0.31, 0.08 * side);
        art.add('plank', '#ab7243', side * 1.28, 2.06, 1.66, 1.04, 0.17, 0.28, -side * 0.8);
      }
    }
    if (falls) {
      const veil = cascade(time, 2.98, 4.72);
      veil.position.z = 1.91;
      veil.material.uniforms.veil.value = 1;
      group.add(veil);
    } else art.add('plank', '#815132', 0, 2.49, 1.38, 3.98, 0.26, 0.53);
  }
  for (let index = 0; index < 56; index++) {
    const side = index % 2 ? 1 : -1;
    const x = side * (1.52 + rng() * 2.85);
    const z = 1.33 + rng() * 1.9;
    const y = (terrainHeight(area.x + x, area.z + z) - ground) / group.scale.y;
    if (falls) {
      if (Math.abs(x) > 3.35) art.fern(x, y + 0.33, z, 1.65);
    } else {
      art.fern(x, y, z, 0.48 + rng() * 0.74);
      if (index % 4 === 0) art.mushroom(x, y, z, 0.23 + rng() * 0.38, '#dc5729');
      else art.flower(x, y, z, 0.16 + rng() * 0.17, index % 3 ? '#fff9db' : '#ee9673');
    }
  }
  for (let step = 0; step < 8; step++) {
    const z = 1.81 + step * 0.55;
    const y = (terrainHeight(area.x, area.z + z) - ground) / group.scale.y;
    if (area.id === 'tunnel') {
      art.add('plank', '#835030', 0, y, z, 1.68, 0.09, 0.25);
      for (const side of [-1, 1]) art.add('plank', '#564944', side * 0.61, y + 0.08, z, 0.086, 0.09, 0.59);
    } else if (tree) art.add('rock', '#b9ac8a', Math.sin(step) * 0.32, y, z, 0.7, 0.1, 0.46);
  }
  group.add(art.build(false, 15));
  group.position.set(area.x, ground, area.z);
  return group;
}

export function cascade(time: { value: number }, width: number, height: number) {
  const sheet = new THREE.PlaneGeometry(width, height, 32, 18).translate(0, height / 2, 0);
  return new THREE.Mesh(sheet, new THREE.ShaderMaterial({
    uniforms: { time, veil: { value: 0 } }, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 flow; uniform float time;
      void main() {
        flow = uv;
        vec3 fall = position;
        fall.x *= 1.28 - uv.y * 0.39;
        fall.z += 0.09 * sin(uv.x * 28.0 + time) - 1.23 * pow(uv.y, 5.0) + 0.42 * pow(1.0 - uv.y, 3.0);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(fall, 1.0);
      }`,
    fragmentShader: `uniform float time, veil; varying vec2 flow;
      void main() {
        float column = flow.x * 90.0 + sin(flow.y * 7.0 + time * 3.0) * 0.35;
        float seed = fract(sin(floor(column) * 31.1) * 451.7);
        float ripple = sin(flow.y * 13.0 + time * (5.0 + seed * 4.0) + seed * 24.0);
        float foam = smoothstep(0.48, 1.0, ripple) * seed + 1.0 - smoothstep(0.0, 0.22, flow.y);
        float density = clamp(foam + 0.25 * sin(column * 0.43) + 0.25, 0.0, 1.0);
        float edge = smoothstep(0.0, 0.09, min(flow.x, 1.0 - flow.x));
        float window = veil * (1.0 - smoothstep(0.21, 0.53, distance(flow, vec2(0.5, 0.12))));
        gl_FragColor = vec4(mix(vec3(0.028,0.32,0.49), vec3(0.87,1.0,1.0), density), edge * (0.61 + 0.36 * density - window * 0.55));
        #include <colorspace_fragment>
      }`,
  }));
}

export function moonGarden(time: { value: number }, player: THREE.Vector3): THREE.Group {
  const art = new Storybook();
  const rng = makeRng(221);
  for (let index = 0; index < 56; index++) {
    const x = rng() * 56 - 28;
    const z = rng() * 56 - 28;
    if (Math.hypot(x, z) > 31 || Math.hypot(x - 14, z + 13) < 7) continue;
    art.flower(x, terrainHeight(x, z), z, 0.24 + rng() * 0.18, '#9cfff1');
    art.mushroom(x + 0.6, terrainHeight(x + 0.6, z), z, 0.32, '#ff91b4');
  }
  const group = art.build(true);
  const material = (group.children[0] as THREE.InstancedMesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material;
  material.onBeforeCompile = shader => {
    shader.uniforms.player = { value: player };
    shader.vertexShader = 'uniform vec3 player;\n' + shader.vertexShader.replace('#include <color_vertex>', `
      #include <color_vertex>
      float nearby = 1.0 - smoothstep(1.0, 5.0, distance(instanceMatrix[3].xz, player.xz));
      vColor.rgb *= 0.28 + nearby * 1.45;
    `);
  };
  group.add(floatingLights(time, 33, 460, '#fff06a'));
  return group;
}