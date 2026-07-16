import * as THREE from 'three';
import { makeRng, terrainHeight } from '../core/utils';
import { WoodlandRoute } from '../minigames/WoodlandRoute';

interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

/** Permanent curved race trail, hurdles and seeded woodland outside the hedge. */
export class WoodlandTrail {
  readonly group = new THREE.Group();

  private route: WoodlandRoute;

  constructor(route: WoodlandRoute, colliders: CircleCollider[]) {
    this.route = route;
    this.group.name = 'WoodlandTrail';
    this.buildTrailRibbon();
    this.buildGateArches();
    this.buildStartSign();
    this.buildFinishGate();
    this.buildHurdles();
    this.buildWoodland(colliders);
  }

  private buildTrailRibbon(): void {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const halfWidth = 2.8;
    const widthSegments = 8;
    const verticesPerRow = widthSegments + 1;

    for (let sampleIndex = 0; sampleIndex < this.route.samples.length; sampleIndex++) {
      const sample = this.route.samples[sampleIndex];
      for (let widthIndex = 0; widthIndex <= widthSegments; widthIndex++) {
        const across = widthIndex / widthSegments;
        const lateral = THREE.MathUtils.lerp(-halfWidth, halfWidth, across);
        const x = sample.position.x + sample.normal.x * lateral;
        const z = sample.position.z + sample.normal.y * lateral;
        positions.push(x, terrainHeight(x, z) + 0.045, z);
        uvs.push(across, sample.s / 4);
      }
      if (sampleIndex === this.route.samples.length - 1) continue;
      const rowStart = sampleIndex * verticesPerRow;
      const nextRowStart = rowStart + verticesPerRow;
      for (let widthIndex = 0; widthIndex < widthSegments; widthIndex++) {
        const start = rowStart + widthIndex;
        const next = nextRowStart + widthIndex;
        indices.push(start, next, start + 1, start + 1, next, next + 1);
      }
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const trail = new THREE.Mesh(
      geometry,
      new THREE.MeshStandardMaterial({ color: '#9a7650', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    trail.receiveShadow = true;
    this.group.add(trail);
  }

  private buildGateArches(): void {
    for (const gateDistance of this.route.gateDistances) {
      const gate = this.buildTimberGate(3.45, '#65452f');
      this.placeOnRoute(gate, gateDistance);
      this.group.add(gate);
    }
  }

  private buildTimberGate(halfWidth: number, color: string): THREE.Group {
    const gate = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
    const postGeometry = new THREE.CylinderGeometry(0.18, 0.24, 3.4, 7);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeometry, wood);
      post.position.set(side * halfWidth, 1.7, 0);
      post.rotation.z = side * 0.025;
      post.castShadow = true;
      gate.add(post);
    }
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, halfWidth * 2.25, 7), wood);
    beam.position.y = 3.25;
    beam.rotation.z = Math.PI / 2;
    beam.castShadow = true;
    gate.add(beam);
    return gate;
  }

  private buildStartSign(): void {
    const start = this.route.pointAt(0);
    const sign = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#765038', roughness: 1, flatShading: true });
    const boardMaterial = new THREE.MeshStandardMaterial({ color: '#d7b174', roughness: 0.95, flatShading: true });
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.1, 6), wood);
    post.position.set(-0.78, 1.05, 0);
    post.castShadow = true;
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.82, 0.18), boardMaterial);
    board.position.y = 2.05;
    board.rotation.z = -0.035;
    board.castShadow = true;
    sign.add(post, board, this.buildSignLabel());
    sign.position.copy(start.position);
    sign.position.x += start.normal.x * 2.45;
    sign.position.z += start.normal.y * 2.45;
    sign.position.y = terrainHeight(sign.position.x, sign.position.z);
    sign.rotation.y = this.route.headingAt(0);
    this.group.add(sign);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.22, 48),
      new THREE.MeshBasicMaterial({ color: '#f0c567', transparent: true, opacity: 0.55, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(this.route.worldAt(0, 0, 0.06));
    this.group.add(ring);
  }

  private buildSignLabel(): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 192;
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.fillStyle = '#4f3827';
    context.font = '900 82px Georgia, serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('TRAIL', canvas.width / 2, canvas.height / 2 + 4);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(1.82, 0.56),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }),
    );
    label.position.set(0, 2.05, -0.101);
    label.rotation.y = Math.PI;
    return label;
  }

  private buildFinishGate(): void {
    const finish = this.buildTimberGate(1.65, '#7b5436');
    const buntingMaterial = new THREE.MeshStandardMaterial({ color: '#d88968', roughness: 0.9, side: THREE.DoubleSide });
    for (let pennantIndex = 0; pennantIndex < 7; pennantIndex++) {
      const pennant = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 3), buntingMaterial);
      pennant.position.set(-1.35 + pennantIndex * 0.45, 2.9 - Math.sin((pennantIndex / 6) * Math.PI) * 0.18, 0.04);
      pennant.rotation.z = Math.PI;
      finish.add(pennant);
    }
    this.placeOnRoute(finish, this.route.totalLength);
    this.group.add(finish);
  }

  private buildHurdles(): void {
    const wood = new THREE.MeshStandardMaterial({ color: '#7c5637', roughness: 1, flatShading: true });
    const paleWood = new THREE.MeshStandardMaterial({ color: '#c28b52', roughness: 1, flatShading: true });
    for (const jumpDistance of this.route.jumpDistances) {
      const hurdle = new THREE.Group();
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.35, 6), wood);
        post.position.set(side * 1.35, 0.675, 0);
        post.castShadow = true;
        hurdle.add(post);
      }
      const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.1, 2.65, 7), paleWood);
      bar.position.y = 0.82;
      bar.rotation.z = Math.PI / 2;
      bar.castShadow = true;
      hurdle.add(bar);
      this.placeOnRoute(hurdle, jumpDistance);
      this.group.add(hurdle);
    }
  }

  private buildWoodland(colliders: CircleCollider[]): void {
    const rng = makeRng(8642);
    const treeCount = 58;
    const trunkGeometry = new THREE.CylinderGeometry(0.24, 0.42, 3.2, 7);
    const crownGeometry = new THREE.IcosahedronGeometry(1.45, 1);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: '#624832', roughness: 1, flatShading: true });
    const crownMaterials = ['#315e38', '#3e7041', '#527e48'].map(
      color => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
    );
    const trunks = new THREE.InstancedMesh(trunkGeometry, trunkMaterial, treeCount);
    const crowns = crownMaterials.map(material => new THREE.InstancedMesh(crownGeometry, material, treeCount));
    const crownCounts = crowns.map(() => 0);
    const dummy = new THREE.Object3D();

    for (let treeIndex = 0; treeIndex < treeCount; treeIndex++) {
      const s = 4 + rng() * (this.route.totalLength - 8);
      const side = treeIndex % 2 === 0 ? -1 : 1;
      const lateral = side * (5.2 + rng() * 4.1);
      const position = this.route.worldAt(s, lateral);
      const scale = 0.8 + rng() * 0.72;
      dummy.position.set(position.x, position.y + 1.6 * scale, position.z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunks.setMatrixAt(treeIndex, dummy.matrix);

      const crownIndex = treeIndex % crowns.length;
      dummy.position.y = position.y + (3.65 + rng() * 0.45) * scale;
      dummy.rotation.set(rng() * 0.3, rng() * Math.PI * 2, rng() * 0.2);
      dummy.scale.set(scale * (1 + rng() * 0.3), scale * (0.8 + rng() * 0.25), scale * (1 + rng() * 0.25));
      dummy.updateMatrix();
      crowns[crownIndex].setMatrixAt(crownCounts[crownIndex]++, dummy.matrix);
      colliders.push({ x: position.x, z: position.z, r: 0.48 * scale });
    }

    trunks.castShadow = true;
    trunks.receiveShadow = true;
    for (let materialIndex = 0; materialIndex < crowns.length; materialIndex++) {
      crowns[materialIndex].count = crownCounts[materialIndex];
      crowns[materialIndex].castShadow = true;
    }
    this.group.add(trunks, ...crowns);

    const stoneGeometry = new THREE.DodecahedronGeometry(0.3, 0);
    const stones = new THREE.InstancedMesh(
      stoneGeometry,
      new THREE.MeshStandardMaterial({ color: '#7b8072', roughness: 1, flatShading: true }),
      46,
    );
    for (let stoneIndex = 0; stoneIndex < 46; stoneIndex++) {
      const s = rng() * this.route.totalLength;
      const lateral = (stoneIndex % 2 === 0 ? -1 : 1) * (3.7 + rng() * 1.1);
      const position = this.route.worldAt(s, lateral);
      dummy.position.set(position.x, position.y + 0.12, position.z);
      dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
      dummy.scale.set(0.7 + rng(), 0.45 + rng() * 0.35, 0.7 + rng());
      dummy.updateMatrix();
      stones.setMatrixAt(stoneIndex, dummy.matrix);
    }
    stones.castShadow = true;
    this.group.add(stones);
  }

  private placeOnRoute(object: THREE.Object3D, s: number): void {
    object.position.copy(this.route.worldAt(s));
    object.rotation.y = this.route.headingAt(s);
  }
}