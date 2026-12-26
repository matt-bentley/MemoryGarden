import * as THREE from 'three';
import { Canopy } from './Canopy';
import { terrainHeight, GARDEN_RADIUS, makeRng } from '../core/utils';

/** Instanced trees, flowers, bushes and swaying grass tufts. */
export class Flora {
  group = new THREE.Group();
  private breeze = { value: 0 };
  private foliage = new Canopy(16 * 6 + 26, 64);
  /** Circle colliders (x, z, radius) for trees/bushes. */
  colliders: { x: number; z: number; r: number }[] = [];
  private reserved: (x: number, z: number) => boolean;

  constructor(reserved: (x: number, z: number) => boolean = () => false) {
    this.reserved = reserved;
    const rng = makeRng(1234);
    this.foliage.castShadow = true;
    this.group.add(this.foliage);
    this.scatterTrees(rng);
    this.scatterBushes(rng);
    this.scatterFlowers(rng);
    this.scatterGrass(rng);
    this.scatterGroundCover(rng);
    this.scatterPathDetails();
  }

  update(time: number): void {
    this.breeze.value = time;
  }

  private dressCrown(mesh: THREE.Mesh, color: string, radius: number): void {
    this.foliage.addCrown(mesh, color, radius);
    mesh.scale.multiplyScalar(0.77);
    mesh.receiveShadow = true;
  }

  /** Avoid placing things on the path or pond. */
  private validSpot(x: number, z: number): boolean {
    const pathX = Math.sin(z * 0.09) * 8;
    if (Math.abs(x - pathX) < 3) return false;
    if (Math.hypot(x - 14, z + 13) < 9.5) return false;
    if (Math.hypot(x, z) > GARDEN_RADIUS - 1) return false;
    if (this.reserved(x, z)) return false;
    return Math.hypot(x, z) > 4; // keep spawn clear
  }

  private scatterTrees(rng: () => number): void {
    const trunkGeo = new THREE.CylinderGeometry(0.2, 0.38, 2.8, 8);
    const rootGeo = new THREE.CylinderGeometry(0.32, 0.54, 0.45, 7);
    const branchGeo = new THREE.CylinderGeometry(0.075, 0.13, 1, 6);
    const leafGeo = new THREE.IcosahedronGeometry(1.08, 1);
    const coniferGeo = new THREE.ConeGeometry(1.45, 2.45, 9);
    const trunkMats = ['#76533b', '#856044', '#684b38'].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }),
    );
    const leafPalettes = [
      ['#416f38', '#568744', '#709c50'],
      ['#4f7840', '#6c944d', '#8baa5b'],
      ['#527641', '#75934c', '#96aa5b'],
    ];
    const blossomColors = ['#eeb5b5', '#f4cbc0', '#dc9fa9'];

    let placed = 0;
    let tries = 0;
    while (placed < 16 && tries++ < 400) {
      const x = (rng() * 2 - 1) * GARDEN_RADIUS;
      const z = (rng() * 2 - 1) * GARDEN_RADIUS;
      if (!this.validSpot(x, z)) continue;
      if (Math.hypot(x, z) < 8.5) continue;
      if (this.colliders.some((c) => Math.hypot(c.x - x, c.z - z) < 6)) continue;

      const y = terrainHeight(x, z);
      const tree = new THREE.Group();
      const scale = 0.82 + rng() * 0.58;
      const trunkMat = trunkMats[Math.floor(rng() * trunkMats.length)];
      const roots = new THREE.Mesh(rootGeo, trunkMat);
      roots.position.y = 0.22;
      roots.rotation.y = rng() * Math.PI;
      roots.castShadow = true;
      tree.add(roots);

      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 1.4;
      trunk.castShadow = true;
      tree.add(trunk);

      const isBlossom = rng() < 0.2;
      const isConifer = !isBlossom && rng() < 0.24;
      const palette = leafPalettes[Math.floor(rng() * leafPalettes.length)];
      const leafMats = palette.map(
        (color) => new THREE.MeshStandardMaterial({ color: isBlossom ? '#ac5664' : color, roughness: 1 }),
      );

      if (isConifer) {
        for (let layer = 0; layer < 3; layer++) {
          const crown = new THREE.Mesh(coniferGeo, leafMats[layer]);
          crown.position.y = 2.35 + layer * 0.9;
          const width = 1 - layer * 0.2;
          crown.scale.set(width, 0.9, width);
          crown.rotation.y = rng() * Math.PI;
          crown.castShadow = true;
          tree.add(crown);
        }
      } else {
        for (let branchIndex = 0; branchIndex < 5; branchIndex++) {
          const angle = (branchIndex / 5) * Math.PI * 2 + rng() * 0.7;
          const start = new THREE.Vector3(0, 1.7 + rng() * 0.75, 0);
          const end = new THREE.Vector3(
            Math.cos(angle) * (0.7 + rng() * 0.55),
            2.8 + rng() * 0.85,
            Math.sin(angle) * (0.7 + rng() * 0.55),
          );
          const direction = end.clone().sub(start);
          const branch = new THREE.Mesh(branchGeo, trunkMat);
          branch.position.copy(start).add(end).multiplyScalar(0.5);
          branch.scale.y = direction.length();
          branch.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
          branch.castShadow = true;
          tree.add(branch);

          const leaves = new THREE.Mesh(leafGeo, leafMats[branchIndex % leafMats.length]);
          leaves.position.copy(end);
          leaves.scale.set(1.05 + rng() * 0.4, 0.8 + rng() * 0.3, 1 + rng() * 0.4);
          leaves.rotation.set(rng(), rng() * Math.PI, rng());
          leaves.castShadow = true;
          tree.add(leaves);
        }

        const crownTop = new THREE.Mesh(leafGeo, leafMats[1]);
        crownTop.position.set(0, 3.75, 0);
        crownTop.scale.set(1.2, 1, 1.2);
        crownTop.castShadow = true;
        tree.add(crownTop);

        if (isBlossom) {
          const blossomGeo = new THREE.IcosahedronGeometry(0.16, 1);
          for (let blossomIndex = 0; blossomIndex < 24; blossomIndex++) {
            const blossom = new THREE.Mesh(
              blossomGeo,
              new THREE.MeshStandardMaterial({
                color: blossomColors[blossomIndex % blossomColors.length],
                roughness: 0.9,
              }),
            );
            const angle = rng() * Math.PI * 2;
            const radius = 0.65 + rng() * 1.15;
            blossom.position.set(
              Math.cos(angle) * radius,
              2.65 + rng() * 1.75,
              Math.sin(angle) * radius,
            );
            blossom.castShadow = true;
            tree.add(blossom);
          }
        }
      }

      tree.position.set(x, y, z);
      tree.scale.setScalar(scale);
      tree.rotation.y = rng() * Math.PI * 2;
      for (const child of tree.children) {
        if (child instanceof THREE.Mesh && child.geometry === leafGeo) {
          this.dressCrown(child, isBlossom ? '#ffadad' : palette[1], 1.18);
        }
      }
      this.group.add(tree);
      this.colliders.push({ x, z, r: 0.55 * scale });
      placed++;
    }
  }

  private scatterBushes(rng: () => number): void {
    const geo = new THREE.IcosahedronGeometry(0.8, 1);
    const colors = ['#3d723e', '#537f3f', '#789647'];
    const mats = colors.map((color) => new THREE.MeshStandardMaterial({ color, roughness: 1 }));
    let placed = 0;
    let tries = 0;
    while (placed < 26 && tries++ < 500) {
      const x = (rng() * 2 - 1) * GARDEN_RADIUS;
      const z = (rng() * 2 - 1) * GARDEN_RADIUS;
      if (!this.validSpot(x, z)) continue;
      if (Math.hypot(x, z) < 5.5) continue;
      const mesh = new THREE.Mesh(geo, mats[Math.floor(rng() * mats.length)]);
      const s = 0.6 + rng() * 0.9;
      mesh.position.set(x, terrainHeight(x, z) + s * 0.5, z);
      mesh.scale.set(s * (1 + rng() * 0.5), s * 0.8, s * (1 + rng() * 0.5));
      mesh.rotation.y = rng() * Math.PI;
      mesh.castShadow = true;
      this.dressCrown(mesh, colors[mats.indexOf(mesh.material)], 0.8);
      this.group.add(mesh);
      this.colliders.push({ x, z, r: s * 0.7 });
      placed++;
    }
  }

  private scatterFlowers(rng: () => number): void {
    const palette = ['#fff9dd', '#ffb330', '#fc7966', '#c19afa', '#fff7eb', '#ff94b8'].map(color => new THREE.Color(color));
    const petals = new THREE.BufferGeometry();
    const vertices: number[] = [];
    const indices: number[] = [];
    for (let petal = 0; petal < 8; petal++) {
      const angle = petal * Math.PI / 4;
      const start = vertices.length / 3;
      for (const [along, across, rise] of [[0, 0, 0], [0.068, -0.03, 0.018], [0.103, -0.019, 0.035], [0.11, 0, 0.04], [0.103, 0.019, 0.035], [0.068, 0.03, 0.018]]) {
        vertices.push(Math.cos(angle) * along - Math.sin(angle) * across, rise, Math.sin(angle) * along + Math.cos(angle) * across);
      }
      for (let edge = 1; edge < 5; edge++) indices.push(start, start + edge + 1, start + edge);
    }
    petals.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    petals.setIndex(indices);
    petals.computeVertexNormals();
    const capacity = 1200;
    const heads = new THREE.InstancedMesh(petals, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), capacity);
    const stems = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.012, 1, 4, 1, true),
      new THREE.MeshLambertMaterial({ color: '#558035' }), capacity);
    const centers = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.035),
      new THREE.MeshLambertMaterial({ color: '#ffa620' }), capacity);
    const dummy = new THREE.Object3D();
    let count = 0;
    for (let patch = 0; patch < 80; patch++) {
      const verge = patch < 40;
      const centerZ = verge ? -29 + patch * 1.5 : (rng() * 2 - 1) * GARDEN_RADIUS;
      const centerX = verge ? Math.sin(centerZ * 0.09) * 8 + (patch % 2 ? 3 : -3) : (rng() * 2 - 1) * GARDEN_RADIUS;
      const tint = palette[patch % palette.length];
      for (let flower = 0; flower < 15; flower++) {
        const angle = rng() * Math.PI * 2;
        const radius = rng() * 1.65;
        const x = centerX + Math.cos(angle) * radius;
        const z = centerZ + Math.sin(angle) * radius;
        if (verge ? Math.abs(x - Math.sin(z * 0.09) * 8) < 2.05 || this.reserved(x, z) : !this.validSpot(x, z)) continue;
        const height = 0.28 + rng() * 0.4;
        dummy.rotation.set(0, 0, 0);
        dummy.position.set(x, terrainHeight(x, z) + height * 0.5, z);
        dummy.scale.set(1, height, 1);
        dummy.updateMatrix();
        stems.setMatrixAt(count, dummy.matrix);
        dummy.position.y += height * 0.5;
        dummy.scale.setScalar(0.52 + rng() * 0.65);
        dummy.rotation.set(rng() - 0.65, angle, rng() - 0.5);
        dummy.updateMatrix();
        heads.setMatrixAt(count, dummy.matrix);
        heads.setColorAt(count, rng() < 0.27 ? palette[0] : tint);
        dummy.translateY(0.014);
        dummy.scale.y *= 0.68;
        dummy.updateMatrix();
        centers.setMatrixAt(count++, dummy.matrix);
      }
    }
    heads.count = centers.count = stems.count = count;
    heads.castShadow = true;
    this.group.add(stems, heads, centers);
  }

  private scatterPathDetails(): void {
    const rng = makeRng(790);
    const bits = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1),
      new THREE.MeshLambertMaterial(), 1450);
    const stones = ['#aa8768', '#dbc399', '#85705f', '#dfb27c'].map(color => new THREE.Color(color));
    const pink = new THREE.Color('#f4a4a5');
    const dummy = new THREE.Object3D();
    for (let index = 0; index < bits.count; index++) {
      const petal = index < 260;
      const z = petal ? 3 + rng() * 16 : (rng() * 2 - 1) * (GARDEN_RADIUS - 1);
      const offset = 2.48 * Math.pow(rng(), petal ? 0.92 : 0.38);
      const x = Math.sin(z * 0.09) * 8 + offset * (rng() < 0.5 ? -1 : 1);
      const size = petal ? 0.023 + rng() * 0.029 : 0.012 + rng() * 0.036 * offset;
      dummy.position.set(x, terrainHeight(x, z) + 0.005, z);
      dummy.rotation.set(rng() * 0.16, rng() * Math.PI, 0);
      dummy.scale.set(size, size * (petal ? 0.11 : 0.32), size * 0.66);
      dummy.updateMatrix();
      bits.setMatrixAt(index, dummy.matrix);
      bits.setColorAt(index, petal ? pink : stones[index % stones.length]);
    }
    bits.receiveShadow = true;
    this.group.add(bits);
  }

  private scatterGrass(rng: () => number): void {
    const tuft = new THREE.BufferGeometry();
    const vertices: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    for (let blade = 0; blade < 5; blade++) {
      const angle = blade * 2.4;
      const height = 0.22 + rng() * 0.22;
      const start = vertices.length / 3;
      for (const [width, rise, bend] of [[-0.024, 0, 0.04], [0.024, 0, 0.04], [-0.016, 0.6, 0.09], [0.016, 0.6, 0.09], [0, 1, 0.19]]) {
        vertices.push(Math.cos(angle) * bend - Math.sin(angle) * width, rise * height,
          Math.sin(angle) * bend + Math.cos(angle) * width);
        colors.push(0.23 + rise * 0.77, 0.35 + rise * 0.65, 0.18 + rise * 0.45);
      }
      indices.push(start, start + 1, start + 2, start + 2, start + 1, start + 3, start + 2, start + 3, start + 4);
    }
    tuft.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    tuft.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    tuft.setIndex(indices);
    tuft.computeVertexNormals();
    const grass = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    grass.onBeforeCompile = shader => {
      shader.uniforms.uTime = this.breeze;
      shader.vertexShader = `uniform float uTime;\n` + shader.vertexShader.replace('#include <project_vertex>', `
        vec2 root = instanceMatrix[3].xz;
        float gust = sin(dot(root, vec2(0.85, 0.54)) + uTime * 1.8) + 0.4 * sin(root.y * 2.0 + uTime * 3.1);
        vec3 wind = vec3(0.42, 0.0, 0.15) * mat3(instanceMatrix);
        transformed += wind * position.y * position.y * gust;
        #include <project_vertex>
      `);
    };
    const count = window.matchMedia('(pointer: coarse)').matches ? 10000 : 18000;
    const patches = new Map<string, { matrix: THREE.Matrix4; tint: THREE.Color }[]>();
    const green = new THREE.Color('#70964a');
    const straw = new THREE.Color('#d1c369');
    const dummy = new THREE.Object3D();
    let i = 0;
    let tries = 0;
    while (i < count && tries++ < count * 5) {
      const z = (rng() * 2 - 1) * GARDEN_RADIUS;
      const path = Math.sin(z * 0.09) * 8;
      const verge = rng() < 0.22;
      const x = verge ? path + (rng() < 0.5 ? -1 : 1) * (1.9 + rng() * 1.6) : (rng() * 2 - 1) * GARDEN_RADIUS;
      if (verge ? Math.hypot(x, z) > GARDEN_RADIUS || this.reserved(x, z) : !this.validSpot(x, z)) continue;
      const meadow = 0.5 + Math.sin(x * 0.8 + z * 0.33) * 0.25 + Math.cos(z * 1.35) * 0.25;
      const scale = (0.47 + rng() * 0.5 + meadow * 0.36) * THREE.MathUtils.smoothstep(Math.abs(x - path), 1.8, 2.85);
      dummy.position.set(x, terrainHeight(x, z) - 0.022, z);
      dummy.rotation.y = rng() * Math.PI * 2;
      dummy.scale.setScalar(scale);
      dummy.updateMatrix();
      const key = `${Math.floor(x / 10)},${Math.floor(z / 10)}`;
      const patch = patches.get(key) ?? [];
      patch.push({ matrix: dummy.matrix.clone(), tint: green.clone().lerp(straw, meadow * rng() * 0.85) });
      patches.set(key, patch);
      i++;
    }
    for (const patch of patches.values()) {
      const mesh = new THREE.InstancedMesh(tuft, grass, patch.length);
      mesh.receiveShadow = true;
      patch.forEach(({ matrix, tint }, index) => {
        mesh.setMatrixAt(index, matrix);
        mesh.setColorAt(index, tint);
      });
      this.group.add(mesh);
    }
  }

  private scatterGroundCover(rng: () => number): void {
    const leafGeo = new THREE.BufferGeometry();
    leafGeo.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0,
      -0.1, 0.18, 0,
      -0.075, 0.48, 0,
      0, 0.72, 0,
      0.075, 0.48, 0,
      0.1, 0.18, 0,
    ], 3));
    leafGeo.setIndex([
      0, 1, 2,
      0, 2, 3,
      0, 3, 4,
      0, 4, 5,
    ]);
    leafGeo.computeVertexNormals();
    const leafMat = new THREE.MeshStandardMaterial({
      color: '#5f8348',
      roughness: 1,
      side: THREE.DoubleSide,
    });
    const clusterCount = 72;
    const leavesPerCluster = 7;
    const leaves = new THREE.InstancedMesh(leafGeo, leafMat, clusterCount * leavesPerCluster);
    const centers = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.07, 6, 4),
      new THREE.MeshStandardMaterial({ color: '#789853', roughness: 1 }),
      clusterCount,
    );
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const direction = new THREE.Vector3();
    let placedClusters = 0;
    let tries = 0;
    while (placedClusters < clusterCount && tries++ < clusterCount * 8) {
      const x = (rng() * 2 - 1) * GARDEN_RADIUS;
      const z = (rng() * 2 - 1) * GARDEN_RADIUS;
      if (!this.validSpot(x, z)) continue;

      const baseY = terrainHeight(x, z) + 0.02;
      const clusterRotation = rng() * Math.PI * 2;
      for (let leafIndex = 0; leafIndex < leavesPerCluster; leafIndex++) {
        const angle = clusterRotation + (leafIndex / leavesPerCluster) * Math.PI * 2 + (rng() - 0.5) * 0.18;
        direction.set(Math.cos(angle) * 0.82, 0.42 + rng() * 0.2, Math.sin(angle) * 0.82).normalize();
        dummy.position.set(x + Math.cos(angle) * 0.025, baseY, z + Math.sin(angle) * 0.025);
        dummy.quaternion.setFromUnitVectors(up, direction);
        dummy.scale.set(0.72 + rng() * 0.3, 0.58 + rng() * 0.28, 1);
        dummy.updateMatrix();
        leaves.setMatrixAt(placedClusters * leavesPerCluster + leafIndex, dummy.matrix);
      }

      dummy.position.set(x, baseY + 0.055, z);
      dummy.quaternion.identity();
      dummy.scale.setScalar(0.8 + rng() * 0.35);
      dummy.updateMatrix();
      centers.setMatrixAt(placedClusters, dummy.matrix);
      placedClusters++;
    }
    leaves.count = placedClusters * leavesPerCluster;
    centers.count = placedClusters;
    this.group.add(leaves, centers);
  }
}
