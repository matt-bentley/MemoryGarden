import * as THREE from 'three';
import { terrainHeight, GARDEN_RADIUS, makeRng } from '../core/utils';

/** Rolling low-poly terrain with a winding path and a picket-fence-ish hedge boundary. */
export class Garden {
  group = new THREE.Group();
  private waterMaterial!: THREE.ShaderMaterial;
  private gateDirections: THREE.Vector2[];

  constructor(gatePositions: readonly THREE.Vector3[] = []) {
    this.gateDirections = gatePositions.map(position => new THREE.Vector2(position.x, position.z).normalize());
    this.buildTerrain();
    this.buildPond();
    this.buildMemoryArch();
    this.buildBoundaryFence();
    this.buildHedge();
  }

  update(time: number): void {
    this.waterMaterial.uniforms.uTime.value = time;
  }

  private buildTerrain(): void {
    const size = 180;
    const segs = 212;
    const geo = new THREE.PlaneGeometry(size, size, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const grassA = new THREE.Color('#6e9f43');
    const grassB = new THREE.Color('#497c36');
    const grassC = new THREE.Color('#91b85c');
    const pathCol = new THREE.Color('#c8a477');
    const pathEdge = new THREE.Color('#78954b');
    const dampBank = new THREE.Color('#61733f');
    const rng = makeRng(42);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = terrainHeight(x, z);
      const pondDist = Math.hypot(x - 14, z + 13);
      pos.setY(i, y);

      // Path: a lazy S-curve through the garden
      const pathX = Math.sin(z * 0.09) * 8;
      const edgeNoise = Math.sin(z * 0.73) * 0.18 + Math.sin(z * 1.91 + 0.7) * 0.08;
      const distToPath = Math.abs(x - pathX + edgeNoise);
      const t = rng();
      const meadowShade = Math.sin(x * 0.12 + z * 0.08) * 0.5 + 0.5;
      c.copy(t < 0.38 ? grassA : t < 0.72 ? grassB : grassC)
        .lerp(grassC, meadowShade * 0.18)
        .offsetHSL((t - 0.5) * 0.018, 0, (t - 0.5) * 0.045);

      if (distToPath < 2.75 && Math.abs(z) < GARDEN_RADIUS) {
        const pathBlend = 1 - THREE.MathUtils.smoothstep(distToPath, 1.75, 2.75);
        const wornPath = pathCol.clone().offsetHSL(0, 0, (t - 0.5) * 0.055);
        c.lerp(pathEdge, 0.25 * pathBlend).lerp(wornPath, pathBlend);
      } else {
        const bankBlend = 1 - THREE.MathUtils.smoothstep(pondDist, 7.2, 10.2);
        c.lerp(dampBank, bankBlend * 0.72);
      }
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.receiveShadow = true;
    this.group.add(terrain);
  }

  private buildPond(): void {
    const pondFloor = new THREE.Mesh(
      new THREE.CircleGeometry(7.15, 64),
      new THREE.MeshStandardMaterial({ color: '#476b55', roughness: 1 }),
    );
    pondFloor.rotation.x = -Math.PI / 2;
    pondFloor.position.set(14, -0.48, -13);
    pondFloor.receiveShadow = true;
    this.group.add(pondFloor);

    const waterGeo = new THREE.CircleGeometry(7, 64);
    const waterPos = waterGeo.attributes.position;
    for (let i = 1; i < waterPos.count; i++) {
      const x = waterPos.getX(i);
      const y = waterPos.getY(i);
      const angle = Math.atan2(y, x);
      const edgeScale = 1 + Math.sin(angle * 5 + 0.8) * 0.038 + Math.sin(angle * 9) * 0.024;
      waterPos.setXY(i, x * edgeScale, y * edgeScale);
    }
    this.waterMaterial = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#42838d') },
        uShallow: { value: new THREE.Color('#8bc1a7') },
        uGlint: { value: new THREE.Color('#d8f0cf') },
      },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vWaterPos;
        varying float vWave;
        void main() {
          vWaterPos = position.xy;
          vec3 p = position;
          vWave = sin(p.x * 1.25 + uTime * 1.1) * 0.5
            + sin(p.y * 1.7 - uTime * 0.8) * 0.3
            + sin((p.x + p.y) * 2.4 + uTime * 0.55) * 0.2;
          p.z += vWave * 0.035;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform vec3 uDeep;
        uniform vec3 uShallow;
        uniform vec3 uGlint;
        varying vec2 vWaterPos;
        varying float vWave;
        void main() {
          float shore = smoothstep(2.0, 7.0, length(vWaterPos));
          float rippleDistance = length(vWaterPos - vec2(1.6, -0.8));
          float ripple = pow(max(0.0, sin(rippleDistance * 5.2 - uTime * 1.25)), 22.0)
            * exp(-rippleDistance * 0.52);
          vec3 color = mix(uDeep, uShallow, shore * 0.72 + vWave * 0.08);
          color = mix(color, uGlint, ripple * 0.1);
          gl_FragColor = vec4(color, 0.9);
        }
      `,
    });
    const water = new THREE.Mesh(
      waterGeo,
      this.waterMaterial,
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(14, -0.04, -13);
    water.renderOrder = 1;
    this.group.add(water);

    // Stones around the pond
    const stoneMats = ['#929688', '#a7a590', '#7e897c'].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.95 }),
    );
    const rng = makeRng(7);
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rng() * 0.22;
      const r = 7.2 + rng() * 0.8;
      const s = 0.18 + rng() * 0.38;
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(s, 0),
        stoneMats[Math.floor(rng() * stoneMats.length)],
      );
      const x = 14 + Math.cos(a) * r;
      const z = -13 + Math.sin(a) * r;
      stone.position.set(x, terrainHeight(x, z) + s * 0.2, z);
      stone.rotation.set(rng() * Math.PI, rng() * Math.PI, 0);
      stone.scale.y = 0.55 + rng() * 0.35;
      stone.castShadow = true;
      this.group.add(stone);
    }

    this.buildPondPlants(rng);
  }

  private buildPondPlants(rng: () => number): void {
    const reedGeo = new THREE.CylinderGeometry(0.025, 0.04, 1, 5);
    const reedMat = new THREE.MeshStandardMaterial({ color: '#627b3f', roughness: 1 });
    const reeds = new THREE.InstancedMesh(reedGeo, reedMat, 96);
    const cattailGeo = new THREE.SphereGeometry(0.075, 7, 5);
    const cattailMat = new THREE.MeshStandardMaterial({ color: '#6b4931', roughness: 1 });
    const cattails = new THREE.InstancedMesh(cattailGeo, cattailMat, 24);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < 96; i++) {
      const angle = rng() * Math.PI * 2;
      const radius = 6.75 + rng() * 1.65;
      const x = 14 + Math.cos(angle) * radius;
      const z = -13 + Math.sin(angle) * radius;
      const height = 0.55 + rng() * 0.9;
      const baseY = radius < 7.1 ? -0.25 : terrainHeight(x, z);
      dummy.position.set(x, baseY + height * 0.5, z);
      dummy.scale.set(0.8 + rng() * 0.5, height, 0.8 + rng() * 0.5);
      dummy.rotation.set((rng() - 0.5) * 0.1, rng() * Math.PI, (rng() - 0.5) * 0.12);
      dummy.updateMatrix();
      reeds.setMatrixAt(i, dummy.matrix);
      if (i < 24) {
        dummy.position.set(x, baseY + height + 0.06, z);
        dummy.scale.set(0.8, 1.65, 0.8);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        cattails.setMatrixAt(i, dummy.matrix);
      }
    }
    reeds.castShadow = true;
    cattails.castShadow = true;
    this.group.add(reeds, cattails);

    const padGeo = new THREE.CircleGeometry(0.52, 12, 0.28, Math.PI * 1.86);
    const padMats = ['#6c9a58', '#83a961', '#5f8b50'].map(
      (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, side: THREE.DoubleSide }),
    );
    for (let i = 0; i < 10; i++) {
      const angle = rng() * Math.PI * 2;
      const radius = 1.2 + Math.sqrt(rng()) * 4.9;
      const pad = new THREE.Mesh(padGeo, padMats[i % padMats.length]);
      pad.rotation.set(-Math.PI / 2, 0, rng() * Math.PI * 2);
      pad.position.set(14 + Math.cos(angle) * radius, 0.01 + rng() * 0.012, -13 + Math.sin(angle) * radius);
      pad.scale.setScalar(0.65 + rng() * 0.7);
      pad.receiveShadow = true;
      this.group.add(pad);

      if (i === 2 || i === 7) {
        const flower = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 8, 5),
          new THREE.MeshStandardMaterial({ color: '#f3ded0', roughness: 0.8 }),
        );
        flower.scale.y = 0.55;
        flower.position.copy(pad.position).setY(0.09);
        this.group.add(flower);
      }
    }
  }

  private buildMemoryArch(): void {
    const z = 15;
    const x = Math.sin(z * 0.09) * 8;
    const pathAngle = Math.atan2(0.72 * Math.cos(z * 0.09), 1);
    const arch = new THREE.Group();
    arch.position.set(x, terrainHeight(x, z), z);
    arch.rotation.y = pathAngle;

    const wood = new THREE.MeshStandardMaterial({ color: '#805735', roughness: 0.94, flatShading: true });
    const darkWood = new THREE.MeshStandardMaterial({ color: '#674329', roughness: 1, flatShading: true });
    const postGeo = new THREE.BoxGeometry(0.3, 3.3, 0.34);
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, wood);
      post.position.set(side * 2, 1.65, 0);
      post.rotation.z = side * -0.018;
      post.castShadow = true;
      post.receiveShadow = true;
      arch.add(post);
    }

    const beam = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.24, 0.4), darkWood);
    beam.position.y = 3.22;
    beam.rotation.z = -0.015;
    beam.castShadow = true;
    arch.add(beam);

    const archTop = new THREE.Mesh(
      new THREE.TorusGeometry(2, 0.11, 6, 32, Math.PI),
      wood,
    );
    archTop.position.y = 1.45;
    archTop.castShadow = true;
    arch.add(archTop);

    const stringCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-1.72, 3.03, -0.23),
      new THREE.Vector3(-0.85, 2.86, -0.25),
      new THREE.Vector3(0, 2.79, -0.26),
      new THREE.Vector3(0.85, 2.86, -0.25),
      new THREE.Vector3(1.72, 3.03, -0.23),
    ]);
    const garland = new THREE.Mesh(
      new THREE.TubeGeometry(stringCurve, 32, 0.018, 5, false),
      new THREE.MeshStandardMaterial({ color: '#59402d', roughness: 1 }),
    );
    garland.castShadow = true;
    arch.add(garland);

    const paper = new THREE.MeshStandardMaterial({ color: '#fff7df', roughness: 0.9 });
    const photoColors = ['#d98568', '#76956b', '#d5a04f', '#8b9ca8', '#c87985'];
    const cardXs = [-1.42, -0.72, 0, 0.72, 1.42];
    for (let i = 0; i < cardXs.length; i++) {
      const cardX = cardXs[i];
      const dip = 2.79 + Math.abs(cardX) * 0.13;
      const card = new THREE.Group();
      card.position.set(cardX, dip - 0.3, -0.25);
      card.rotation.z = (i - 2) * 0.025;

      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.025), paper);
      frame.castShadow = true;
      card.add(frame);

      const photoMat = new THREE.MeshStandardMaterial({ color: photoColors[i], roughness: 0.88 });
      for (const face of [-1, 1]) {
        const photo = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.32), photoMat);
        photo.position.set(0, 0.06, face * 0.014);
        photo.rotation.y = face < 0 ? Math.PI : 0;
        card.add(photo);
      }

      const peg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.07), darkWood);
      peg.position.y = 0.31;
      card.add(peg);
      arch.add(card);
    }

    const vineMat = new THREE.MeshStandardMaterial({ color: '#52713d', roughness: 1 });
    for (const side of [-1, 1]) {
      const vineCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 2.08, 0.1, 0.18),
        new THREE.Vector3(side * 1.93, 0.9, -0.18),
        new THREE.Vector3(side * 2.08, 1.8, 0.16),
        new THREE.Vector3(side * 1.92, 2.75, -0.14),
        new THREE.Vector3(side * 1.55, 3.32, 0.08),
      ]);
      arch.add(new THREE.Mesh(new THREE.TubeGeometry(vineCurve, 24, 0.035, 5, false), vineMat));
    }

    const leafGeo = new THREE.IcosahedronGeometry(0.13, 1);
    const leaves = new THREE.InstancedMesh(leafGeo, vineMat, 24);
    const blossomGeo = new THREE.IcosahedronGeometry(0.105, 1);
    const pinkBlossoms = new THREE.InstancedMesh(
      blossomGeo,
      new THREE.MeshStandardMaterial({ color: '#e7a2a3', roughness: 0.9 }),
      9,
    );
    const creamBlossoms = new THREE.InstancedMesh(
      blossomGeo,
      new THREE.MeshStandardMaterial({ color: '#f0cf79', roughness: 0.9 }),
      9,
    );
    const dummy = new THREE.Object3D();
    const rng = makeRng(1515);
    for (let i = 0; i < 24; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const height = 0.22 + (i / 24) * 3.05;
      dummy.position.set(side * (1.95 + (rng() - 0.5) * 0.32), height, (rng() - 0.5) * 0.42);
      dummy.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
      dummy.scale.set(1.4, 0.55, 0.8);
      dummy.updateMatrix();
      leaves.setMatrixAt(i, dummy.matrix);
      if (i < 18) {
        dummy.position.x += side * (0.08 + rng() * 0.12);
        dummy.position.y += (rng() - 0.5) * 0.2;
        dummy.scale.setScalar(0.8 + rng() * 0.45);
        dummy.updateMatrix();
        (i % 2 === 0 ? pinkBlossoms : creamBlossoms).setMatrixAt(Math.floor(i / 2), dummy.matrix);
      }
    }
    leaves.castShadow = true;
    pinkBlossoms.castShadow = true;
    creamBlossoms.castShadow = true;
    arch.add(leaves, pinkBlossoms, creamBlossoms);
    this.group.add(arch);
  }

  private buildHedge(): void {
    const rng = makeRng(99);
    const geometries = [
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.SphereGeometry(1, 7, 5),
      new THREE.DodecahedronGeometry(1, 0),
    ];
    const layers = [
      {
        count: 96,
        offset: 1.15,
        minScale: 0.85,
        scaleRange: 0.75,
        heightMin: 0.52,
        heightRange: 0.28,
        colors: ['#557d42', '#648b49', '#476f3b'],
      },
      {
        count: 68,
        offset: 4.35,
        minScale: 1.45,
        scaleRange: 1.15,
        heightMin: 0.68,
        heightRange: 0.3,
        colors: ['#355f36', '#426c3c', '#2e5632'],
      },
    ];

    for (const layer of layers) {
      const capacity = Math.ceil(layer.count / geometries.length);
      const variants = geometries.map((geometry, index) => new THREE.InstancedMesh(
        geometry,
        new THREE.MeshStandardMaterial({ color: layer.colors[index], roughness: 1, flatShading: true }),
        capacity,
      ));
      const variantCounts = variants.map(() => 0);
      const dummy = new THREE.Object3D();
      for (let i = 0; i < layer.count; i++) {
        const spacing = (Math.PI * 2) / layer.count;
        const a = i * spacing + (rng() - 0.5) * spacing * 0.65;
        const r = GARDEN_RADIUS + layer.offset + Math.sin(a * 5.0 + 0.7) * 0.45 + rng() * 0.7;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        if (this.isGateOpening(x, z, 4.8)) continue;
        const scale = layer.minScale + rng() * layer.scaleRange;
        const height = scale * (layer.heightMin + rng() * layer.heightRange);
        dummy.position.set(x, terrainHeight(x, z) + height * 0.62, z);
        dummy.scale.set(scale * (0.8 + rng() * 0.42), height, scale * (0.82 + rng() * 0.38));
        dummy.rotation.y = rng() * Math.PI;
        dummy.updateMatrix();
        const variantIndex = i % variants.length;
        variants[variantIndex].setMatrixAt(variantCounts[variantIndex], dummy.matrix);
        variantCounts[variantIndex]++;
      }
      for (let i = 0; i < variants.length; i++) {
        variants[i].count = variantCounts[i];
        variants[i].castShadow = true;
        variants[i].receiveShadow = true;
        this.group.add(variants[i]);
      }
    }
  }

  private buildBoundaryFence(): void {
    const postCount = 72;
    const radius = GARDEN_RADIUS + 2.65;
    const postGeo = new THREE.CylinderGeometry(0.11, 0.15, 1.75, 6);
    const railGeo = new THREE.CylinderGeometry(0.07, 0.085, 1, 5);
    const woodMat = new THREE.MeshStandardMaterial({ color: '#76563c', roughness: 1, flatShading: true });
    const posts = new THREE.InstancedMesh(postGeo, woodMat, postCount);
    const rails = new THREE.InstancedMesh(railGeo, woodMat, postCount * 2);
    const dummy = new THREE.Object3D();
    const up = new THREE.Vector3(0, 1, 0);
    const start = new THREE.Vector3();
    const end = new THREE.Vector3();
    const direction = new THREE.Vector3();
    const rng = makeRng(712);
    let writtenPosts = 0;
    let writtenRails = 0;

    for (let i = 0; i < postCount; i++) {
      const angle = (i / postCount) * Math.PI * 2;
      const nextAngle = ((i + 1) / postCount) * Math.PI * 2;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const groundY = terrainHeight(x, z);
      if (!this.isGateOpening(x, z, 4.5)) {
        dummy.position.set(x, groundY + 0.82, z);
        dummy.quaternion.setFromAxisAngle(up, rng() * Math.PI);
        dummy.scale.set(0.85 + rng() * 0.25, 0.9 + rng() * 0.14, 0.85 + rng() * 0.25);
        dummy.updateMatrix();
        posts.setMatrixAt(writtenPosts++, dummy.matrix);
      }

      const nextX = Math.cos(nextAngle) * radius;
      const nextZ = Math.sin(nextAngle) * radius;
      const nextGroundY = terrainHeight(nextX, nextZ);
      const middleX = (x + nextX) * 0.5;
      const middleZ = (z + nextZ) * 0.5;
      if (this.isGateOpening(x, z, 4.5) || this.isGateOpening(nextX, nextZ, 4.5) || this.isGateOpening(middleX, middleZ, 4.5)) {
        continue;
      }
      for (let railIndex = 0; railIndex < 2; railIndex++) {
        const railHeight = railIndex === 0 ? 0.58 : 1.15;
        start.set(x, groundY + railHeight, z);
        end.set(nextX, nextGroundY + railHeight, nextZ);
        direction.copy(end).sub(start);
        dummy.position.copy(start).add(end).multiplyScalar(0.5);
        dummy.quaternion.setFromUnitVectors(up, direction.clone().normalize());
        dummy.scale.set(1, direction.length() * 1.035, 1);
        dummy.updateMatrix();
        rails.setMatrixAt(writtenRails++, dummy.matrix);
      }
    }
    posts.count = writtenPosts;
    rails.count = writtenRails;
    posts.castShadow = true;
    posts.receiveShadow = true;
    rails.castShadow = true;
    this.group.add(posts, rails);
  }

  private isGateOpening(x: number, z: number, halfWidth: number): boolean {
    return this.gateDirections.some((radial) => {
      const radialDistance = x * radial.x + z * radial.y;
      const tangentDistance = Math.abs(-x * radial.y + z * radial.x);
      return radialDistance > 0 && tangentDistance <= halfWidth;
    });
  }
}
