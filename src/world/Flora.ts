import * as THREE from 'three';
import { terrainHeight, GARDEN_RADIUS, makeRng } from '../core/utils';

/** Instanced trees, flowers, bushes and swaying grass tufts. */
export class Flora {
  group = new THREE.Group();
  private grassMat: THREE.ShaderMaterial;
  /** Circle colliders (x, z, radius) for trees/bushes. */
  colliders: { x: number; z: number; r: number }[] = [];
  private reserved: (x: number, z: number) => boolean;

  constructor(reserved: (x: number, z: number) => boolean = () => false) {
    this.reserved = reserved;
    const rng = makeRng(1234);
    this.grassMat = this.makeGrassMaterial();
    this.scatterTrees(rng);
    this.scatterBushes(rng);
    this.scatterFlowers(rng);
    this.scatterGrass(rng);
    this.scatterGroundCover(rng);
  }

  update(time: number): void {
    this.grassMat.uniforms.uTime.value = time;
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
        (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.96, flatShading: true }),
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
      this.group.add(tree);
      this.colliders.push({ x, z, r: 0.55 * scale });
      placed++;
    }
  }

  private scatterBushes(rng: () => number): void {
    const geo = new THREE.IcosahedronGeometry(0.8, 1);
    const colors = ['#4c8a3f', '#5f9e49', '#6fae52'];
    const mats = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 1, flatShading: true }));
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
      this.group.add(mesh);
      this.colliders.push({ x, z, r: s * 0.7 });
      placed++;
    }
  }

  private scatterFlowers(rng: () => number): void {
    // Instanced flowers: stem + petal head, in cheerful patches
    const petalColors = ['#ff7eb6', '#ffd166', '#ff9770', '#c77dff', '#fff'];
    const stemGeo = new THREE.CylinderGeometry(0.02, 0.03, 0.4, 4);
    const petalGeo = new THREE.SphereGeometry(0.065, 6, 4);
    const centerGeo = new THREE.SphereGeometry(0.045, 6, 4);
    const stemMat = new THREE.MeshStandardMaterial({ color: '#4c8a3f', roughness: 1 });
    const centerMat = new THREE.MeshStandardMaterial({ color: '#d69c3d', roughness: 0.8 });

    const patchCount = 14;
    for (let p = 0; p < patchCount; p++) {
      let px = 0;
      let pz = 0;
      let ok = false;
      for (let t = 0; t < 40 && !ok; t++) {
        px = (rng() * 2 - 1) * GARDEN_RADIUS;
        pz = (rng() * 2 - 1) * GARDEN_RADIUS;
        ok = this.validSpot(px, pz);
      }
      if (!ok) continue;
      const color = petalColors[Math.floor(rng() * petalColors.length)];
      const headMat = new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
      const n = 6 + Math.floor(rng() * 9);
      const stems = new THREE.InstancedMesh(stemGeo, stemMat, n);
      const petals = new THREE.InstancedMesh(petalGeo, headMat, n * 5);
      const centers = new THREE.InstancedMesh(centerGeo, centerMat, n);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < n; i++) {
        const a = rng() * Math.PI * 2;
        const r = rng() * 1.8;
        const x = px + Math.cos(a) * r;
        const z = pz + Math.sin(a) * r;
        const y = terrainHeight(x, z);
        dummy.position.set(x, y + 0.2, z);
        dummy.rotation.set((rng() - 0.5) * 0.3, 0, (rng() - 0.5) * 0.3);
        dummy.updateMatrix();
        stems.setMatrixAt(i, dummy.matrix);
        for (let petalIndex = 0; petalIndex < 5; petalIndex++) {
          const petalAngle = (petalIndex / 5) * Math.PI * 2;
          dummy.position.set(
            x + Math.cos(petalAngle) * 0.075,
            y + 0.43,
            z + Math.sin(petalAngle) * 0.075,
          );
          dummy.rotation.set(0, -petalAngle, Math.PI / 2);
          dummy.scale.set(1.25, 0.55, 0.8);
          dummy.updateMatrix();
          petals.setMatrixAt(i * 5 + petalIndex, dummy.matrix);
        }
        dummy.position.set(x, y + 0.455, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.setScalar(1);
        dummy.updateMatrix();
        centers.setMatrixAt(i, dummy.matrix);
      }
      petals.castShadow = true;
      this.group.add(stems, petals, centers);
    }
  }

  private makeGrassMaterial(): THREE.ShaderMaterial {
    return new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([
        THREE.UniformsLib.fog,
        {
          uTime: { value: 0 },
          uColorA: { value: new THREE.Color('#3f7437') },
          uColorB: { value: new THREE.Color('#73a553') },
        },
      ]),
      fog: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        #include <fog_pars_vertex>
        uniform float uTime;
        varying float vH;
        varying float vPatch;
        void main() {
          vH = uv.y;
          vec4 world = instanceMatrix * vec4(position, 1.0);
          float sway = sin(uTime * 1.6 + world.x * 0.8 + world.z * 0.6) * 0.14 * vH;
          world.x += sway;
          world.z += sway * 0.6;
          vPatch = sin(world.x * 0.18 + 0.7) * sin(world.z * 0.21 - 0.4) * 0.5 + 0.5;
          vec4 mvPosition = viewMatrix * modelMatrix * world;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }
      `,
      fragmentShader: /* glsl */ `
        #include <fog_pars_fragment>
        uniform vec3 uColorA;
        uniform vec3 uColorB;
        varying float vH;
        varying float vPatch;
        void main() {
          vec3 color = mix(uColorA, uColorB, vH);
          color *= mix(0.72, 0.9 + vPatch * 0.06, vH);
          gl_FragColor = vec4(color, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          #include <fog_fragment>
        }
      `,
    });
  }

  private scatterGrass(rng: () => number): void {
    // Blade = tapered quad (narrow at the tip, like real grass)
    const blade = new THREE.PlaneGeometry(0.085, 0.4, 1, 3);
    blade.translate(0, 0.2, 0);
    {
      const p = blade.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const h = p.getY(v) / 0.4; // 0 at base, 1 at tip
        p.setX(v, p.getX(v) * (1 - h * 0.85));
        // slight curve
        p.setZ(v, Math.pow(h, 2) * 0.08);
      }
      blade.computeVertexNormals();
    }
    const count = 4600;
    const inst = new THREE.InstancedMesh(blade, this.grassMat, count);
    const dummy = new THREE.Object3D();
    let i = 0;
    let tries = 0;
    while (i < count && tries++ < count * 5) {
      const x = (rng() * 2 - 1) * GARDEN_RADIUS;
      const z = (rng() * 2 - 1) * GARDEN_RADIUS;
      if (!this.validSpot(x, z)) continue;
      const meadowPattern = Math.sin(x * 0.18 + 0.7) * 0.5 + Math.sin(z * 0.21 - 0.4) * 0.5;
      if (rng() > 0.48 + meadowPattern * 0.18) continue;
      dummy.position.set(x, terrainHeight(x, z), z);
      dummy.rotation.y = rng() * Math.PI;
      const s = 0.55 + rng() * 0.9;
      dummy.scale.set(s * (0.75 + rng() * 0.5), s, s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      i++;
    }
    inst.count = i;
    this.group.add(inst);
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
