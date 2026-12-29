import * as THREE from 'three';
import { DOG_BREEDS, type DogColors, type DogProfile } from './DogConfig';

const reducedIndices = new WeakMap<THREE.BufferGeometry, THREE.BufferAttribute | null>();

function prepareDetail(geometry: THREE.BufferGeometry): void {
  if (reducedIndices.has(geometry) || !geometry.index || typeof Worker === 'undefined') return;
  reducedIndices.set(geometry, null);
  const position = geometry.attributes.position;
  if (!(position instanceof THREE.BufferAttribute) || !(position.array instanceof Float32Array)) return;
  try {
    const worker = new Worker(new URL('./coat.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }: MessageEvent<Uint32Array | null>) => {
      if (data) reducedIndices.set(geometry, new THREE.BufferAttribute(data, 1));
      worker.terminate();
    };
    worker.onerror = () => worker.terminate();
    const indices = new Uint32Array(geometry.index.array);
    const positions = position.array.slice();
    worker.postMessage({ indices, positions }, [indices.buffer, positions.buffer]);
  } catch {
    return;
  }
}

export class DogCoat {
  private readonly mesh: THREE.SkinnedMesh;
  private readonly original: THREE.BufferGeometry;
  private readonly defaults: DogColors;
  private readonly collar: THREE.MeshStandardMaterial;
  private readonly nose: THREE.MeshStandardMaterial;
  private readonly spottedEars: boolean;
  private weights!: Float32Array;
  private colors: DogColors;

  constructor(model: THREE.Object3D, profile: DogProfile, fullDetailDistance: number) {
    const meshes = new Map<string, THREE.SkinnedMesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>>();
    model.traverse(node => {
      if (!(node instanceof THREE.SkinnedMesh)) return;
      node.castShadow = true;
      meshes.set(node.material.name, node);
    });
    const collar = meshes.get('Cherry leather')!;
    const nose = meshes.get('Cocoa nose')!;
    this.collar = collar.material = collar.material.clone();
    this.nose = nose.material = nose.material.clone();
    this.mesh = meshes.get('Apricot and cream')!;
    this.original = this.mesh.geometry;
    if (!this.original.boundingSphere) this.original.computeBoundingSphere();
    const animatedBounds = this.original.boundingSphere!.clone();
    animatedBounds.radius *= 1.6;
    for (const part of meshes.values()) {
      part.boundingSphere = animatedBounds;
      part.frustumCulled = true;
      part.castShadow = part === this.mesh || part === nose || part === collar;
    }
    prepareDetail(this.original);
    const center = new THREE.Vector3();
    let fullIndex: THREE.BufferAttribute | null;
    const reduce = () => {
      const geometry = this.mesh.geometry;
      fullIndex = geometry.index;
      const reduced = reducedIndices.get(this.original);
      if (reduced) geometry.setIndex(reduced);
    };
    const restore = () => this.mesh.geometry.setIndex(fullIndex);
    this.mesh.onBeforeShadow = reduce;
    this.mesh.onAfterShadow = restore;
    this.mesh.onBeforeRender = (renderer, _scene, camera) => {
      center.setFromMatrixPosition(this.mesh.matrixWorld);
      if (renderer.getRenderTarget() || center.distanceToSquared(camera.position) > fullDetailDistance ** 2) reduce();
      else fullIndex = this.mesh.geometry.index;
    };
    this.mesh.onAfterRender = restore;
    this.defaults = DOG_BREEDS[profile.breedId].defaults.colors;
    this.colors = this.defaults;
    this.spottedEars = profile.breedId === 'dalmatian';
    this.setColors(profile.colors);
  }

  private paintWeights(): Float32Array {
    const { color, skinIndex, skinWeight } = this.original.attributes;
    const weights = new Float32Array(color.count * 4);
    const body = new THREE.Color(this.defaults.body);
    const paint = new THREE.Color(this.defaults.marking);
    const axis = new THREE.Vector3(paint.r - body.r, paint.g - body.g, paint.b - body.b);
    axis.divideScalar(axis.lengthSq());
    const bones = this.mesh.skeleton.bones;
    for (let index = 0; index < color.count; index++) {
      let ear = 0, paw = 0, fur = 0;
      for (let slot = 0; slot < 4; slot++) {
        const weight = skinWeight.getComponent(index, slot);
        if (!weight) continue;
        const name = bones[skinIndex.getComponent(index, slot)].name;
        if (name.startsWith('Ear')) ear += weight;
        else if (name.startsWith('Paw')) paw += weight;
        else if (name !== 'Tongue') fur += weight;
      }
      const marking = THREE.MathUtils.clamp((color.getX(index) - body.r) * axis.x +
        (color.getY(index) - body.g) * axis.y + (color.getZ(index) - body.b) * axis.z, 0, 1);
      const spot = this.spottedEars ? ear * marking : 0;
      weights[index * 4] = fur * (1 - marking);
      weights[index * 4 + 1] = ear - spot;
      weights[index * 4 + 2] = fur * marking + spot;
      weights[index * 4 + 3] = paw;
    }
    return weights;
  }

  setColors(colors: DogColors): void {
    this.collar.color.set(colors.collar);
    this.nose.color.set(colors.nose);
    const keys = ['body', 'accent', 'marking', 'paws'] as const;
    if (keys.every(key => this.colors[key] === colors[key])) return;
    this.colors = colors;
    if (this.mesh.geometry === this.original) {
      this.mesh.geometry = this.original.clone();
      this.weights = this.paintWeights();
    }
    const offsets = keys.map(key => {
      const source = new THREE.Color(this.defaults[key]);
      const target = new THREE.Color(colors[key]);
      return new THREE.Vector3(target.r - source.r, target.g - source.g, target.b - source.b);
    });
    const source = this.original.attributes.color;
    const target = this.mesh.geometry.attributes.color;
    const shade = new THREE.Vector3();
    for (let index = 0; index < source.count; index++) {
      shade.fromBufferAttribute(source, index);
      for (let slot = 0; slot < offsets.length; slot++) shade.addScaledVector(offsets[slot], this.weights[index * 4 + slot]);
      shade.clampScalar(0, 1);
      target.setXYZ(index, shade.x, shade.y, shade.z);
    }
    target.needsUpdate = true;
  }

  dispose(): void {
    if (this.mesh.geometry !== this.original) this.mesh.geometry.dispose();
    this.collar.dispose();
    this.nose.dispose();
  }
}