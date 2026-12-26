import * as THREE from 'three';
import { Canopy, firNeedles } from './Canopy';
import { paintedRail, surface, weatheredRock } from './Surfaces';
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
    const colors: number[] = [];
    const widthSegments = 18;
    const rng = makeRng(2158);
    const verticesPerRow = widthSegments + 1;

    for (let sampleIndex = 0; sampleIndex < this.route.samples.length; sampleIndex++) {
      const sample = this.route.samples[sampleIndex];
      const left = 2.72 + Math.sin(sample.s * 0.77) * 0.18 + rng() * 0.22;
      const right = 2.67 + Math.cos(sample.s * 0.46) * 0.22 + rng() * 0.23;
      for (let widthIndex = 0; widthIndex <= widthSegments; widthIndex++) {
        const across = widthIndex / widthSegments;
        const lateral = THREE.MathUtils.lerp(-left, right, across);
        const x = sample.position.x + sample.normal.x * lateral;
        const z = sample.position.z + sample.normal.y * lateral;
        const edge = THREE.MathUtils.smoothstep(Math.abs(lateral), 1.72, 2.9);
        const wear = 0.92 + Math.sin(x * 0.82 + z) * 0.07 + rng() * 0.07;
        colors.push(wear - edge * 0.42, wear - edge * 0.21, wear - edge * 0.39);
        positions.push(x, terrainHeight(x, z) + 0.046 - edge * 0.039 + rng() * 0.009, z);
        uvs.push(across, sample.s / 5.5 + Math.sin(x + z) * 0.026);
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
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const earth = surface('trail', '#d4a676');
    earth.vertexColors = true;
    const trail = new THREE.Mesh(geometry, earth);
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
    const wood = surface('wood', color);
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
    const wood = surface('wood', '#765038');
    const boardMaterial = surface('wood', '#ebc489');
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
    const buntingMaterial = surface('fabric', '#ffffff');
    buntingMaterial.side = THREE.DoubleSide;
    const cloth = new THREE.BufferGeometry();
    cloth.setAttribute('position', new THREE.Float32BufferAttribute([-0.205, 0, 0, 0, -0.43, 0.12, 0.205, 0, 0, 0, 0, 0.055], 3));
    cloth.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0.5, 0, 1, 1, 0.5, 1], 2));
    cloth.setIndex([0, 1, 3, 3, 1, 2]);
    cloth.computeVertexNormals();
    const pennants = new THREE.InstancedMesh(cloth, buntingMaterial, 7);
    const cord: THREE.Vector3[] = [];
    for (let pennantIndex = 0; pennantIndex < 7; pennantIndex++) {
      const pennant = new THREE.Object3D();
      const angle = pennantIndex / 6 * Math.PI;
      pennant.position.set(-1.35 + pennantIndex * 0.45, 2.96 - Math.sin(angle) * 0.18, 0.04);
      pennant.rotation.z = -0.2 * Math.cos(angle);
      pennant.updateMatrix();
      pennants.setMatrixAt(pennantIndex, pennant.matrix);
      pennants.setColorAt(pennantIndex, new THREE.Color(['#f27852', '#ffe7ab', '#459888'][pennantIndex % 3]));
      cord.push(pennant.position);
    }
    cord.unshift(new THREE.Vector3(-1.65, 3.02, 0.04));
    cord.push(new THREE.Vector3(1.65, 3.02, 0.04));
    finish.add(pennants, new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(cord), 24, 0.018, 6), surface('fabric', '#efe2ba')));
    this.placeOnRoute(finish, this.route.totalLength);
    this.group.add(finish);
  }

  private buildHurdles(): void {
    const wood = surface('wood', '#92633c');
    const rail = paintedRail(0.092, 2.75, '#cd5138');
    for (const jumpDistance of this.route.jumpDistances) {
      const hurdle = new THREE.Group();
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 1.35, 6), wood);
        post.position.set(side * 1.35, 0.675, 0);
        post.castShadow = true;
        hurdle.add(post);
      }
      const bar = rail.clone();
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
    const crownGeometry = new THREE.IcosahedronGeometry(1.29, 1);
    const canopy = new Canopy(treeCount, 44);
    const trunkMaterial = surface('wood', '#71543a');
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
      canopy.addCrown(dummy, crownMaterials[crownIndex].color, 1.55);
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
    this.group.add(trunks, ...crowns, canopy);
    this.buildForestEdge();

    const rock = surface('stone', '#ffffff');
    rock.vertexColors = true;
    const stones = new THREE.InstancedMesh(weatheredRock(), rock, 192);
    const scatter = new THREE.InstancedMesh(weatheredRock(0), rock, 1900);
    const blade = new THREE.BufferGeometry();
    blade.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.14, 0.37, -0.083, 0.16, 0.41, 0, 0.14, 0.37, 0.083, 0.46, 0.52, 0], 3));
    blade.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3]);
    blade.computeVertexNormals();
    const leaves = new THREE.InstancedMesh(blade, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 5600);
    for (const batch of [stones, scatter, leaves]) {
      const cluster = batch === stones ? 4 : batch === leaves ? 8 : 1;
      let distance = 0;
      let verge = 0;
      for (let index = 0; index < batch.count; index++) {
        const part = index % cluster;
        if (!part) {
          distance = rng() * this.route.totalLength;
          const side = rng() < 0.5 ? -1 : 1;
          verge = side * (batch === scatter ? 2.87 * Math.sqrt(rng()) : batch === stones ? 3.7 + rng() * 1.1 : 2.55 + rng() ** 2 * 2.9);
        }
        const offset = batch === stones && part ? 1.9 * (rng() - 0.5) : 0;
        dummy.position.copy(this.route.worldAt(distance + offset, verge));
        dummy.rotation.set(0, rng() * Math.PI * 2, rng() * 0.36 - 0.18);
        if (batch === leaves) {
          dummy.scale.setScalar(0.32 + rng() * 0.89);
          dummy.rotation.z = -rng() * 0.6;
          batch.setColorAt(index, new THREE.Color().setHSL(0.19 + rng() * 0.09, 0.38, 0.22 + rng() * 0.22));
        } else {
          const size = batch === stones ? (0.47 + rng() * 0.52) / (part + 1) : 0.018 + rng() ** 3 * 0.091;
          dummy.scale.set(size * (0.9 + rng() * 0.6), size * (0.36 + rng() * 0.41), size * (0.48 + rng() * 0.57));
          dummy.position.y += batch === stones ? size * 0.11 : 0.048;
          batch.setColorAt(index, new THREE.Color(['#a19b90', '#898578', '#b7a890', '#807769', '#c8b590'][Math.floor(rng() * 5)]));
        }
        dummy.updateMatrix();
        batch.setMatrixAt(index, dummy.matrix);
      }
      batch.receiveShadow = true;
      this.group.add(batch);
    }
    stones.castShadow = true;
  }

  private buildForestEdge(): void {
    const rng = makeRng(92752);
    const trees = 156;
    const tier = new THREE.ConeGeometry(1, 1, 15, 3, true);
    const positions = tier.attributes.position;
    for (let index = 0; index < positions.count; index++) {
      const tip = positions.getY(index) + 0.5;
      tier.attributes.uv.setXY(index, tier.attributes.uv.getX(index) * 14, tip);
      const spray = 1 + (1 - tip) * (0.19 * Math.cos(index * 7 * Math.PI / 8) + rng() * 0.23);
      positions.setXYZ(index, positions.getX(index) * spray, tip - (1 - tip) * rng() * 0.22, positions.getZ(index) * spray);
    }
    tier.computeVertexNormals();
    const firs = new THREE.InstancedMesh(tier, new THREE.MeshLambertMaterial({
      side: THREE.DoubleSide, map: firNeedles, alphaTest: 0.32,
    }), trees * 5);
    const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.17, 1, 7), surface('wood', '#533b2c'), trees);
    const dummy = new THREE.Object3D();
    for (let index = 0; index < trees; index++) {
      const distance = 10 + rng() * (this.route.totalLength - 20);
      const offset = 9 + rng() * 13;
      const first = this.route.worldAt(distance, offset);
      const second = this.route.worldAt(distance, -offset);
      const anchor = first.distanceToSquared(new THREE.Vector3(-52, 0, 0)) > second.distanceToSquared(new THREE.Vector3(-52, 0, 0)) ? first : second;
      const height = 5 + rng() * 9;
      dummy.position.copy(anchor);
      dummy.position.y += height * 0.2 - 0.35;
      dummy.scale.set(height * 0.14, height * 0.5, height * 0.14);
      dummy.updateMatrix();
      trunks.setMatrixAt(index, dummy.matrix);
      const hue = 0.28 + rng() * 0.1;
      for (let layer = 0; layer < 5; layer++) {
        const spread = height * (0.205 - layer * 0.032);
        dummy.position.y = anchor.y + height * (0.15 + layer * 0.148);
        dummy.rotation.y = rng() * Math.PI * 2;
        dummy.scale.set(spread, height * (0.39 - layer * 0.03), spread);
        dummy.updateMatrix();
        firs.setMatrixAt(index * 5 + layer, dummy.matrix);
        firs.setColorAt(index * 5 + layer, new THREE.Color().setHSL(hue, 0.31, 0.115 + 0.027 * layer + rng() * 0.06));
      }
    }
    this.group.add(firs, trunks);
  }

  private placeOnRoute(object: THREE.Object3D, s: number): void {
    object.position.copy(this.route.worldAt(s));
    object.rotation.y = this.route.headingAt(s);
  }
}