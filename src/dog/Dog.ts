import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { DogCoat } from './DogCoat';
import { bambiConfig, defaultDogConfig, resolveDogProfile, type DogBreedId, type DogProfile } from './DogConfig';

export type { DogProfile } from './DogConfig';

const models = new Map<DogBreedId, GLTF>();
const modelScale = 0.6;
let contactShadowTexture: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (contactShadowTexture) return contactShadowTexture;
  const canvas = document.createElement('canvas');
  canvas.width = 96;
  canvas.height = 96;
  const context = canvas.getContext('2d')!;
  const gradient = context.createRadialGradient(48, 48, 4, 48, 48, 46);
  gradient.addColorStop(0, 'rgba(55, 39, 24, 0.52)');
  gradient.addColorStop(0.46, 'rgba(55, 39, 24, 0.28)');
  gradient.addColorStop(1, 'rgba(55, 39, 24, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 96, 96);
  contactShadowTexture = new THREE.CanvasTexture(canvas);
  contactShadowTexture.colorSpace = THREE.SRGBColorSpace;
  return contactShadowTexture;
}

export const ZIGGY = resolveDogProfile(defaultDogConfig());
export const BAMBI = resolveDogProfile(bambiConfig());
export const DOG_PROFILES: Record<string, DogProfile> = { Ziggy: ZIGGY, Bambi: BAMBI };

export class Dog {
  readonly group = new THREE.Group();
  readonly body = new THREE.Group();
  readonly model: THREE.Object3D;
  readonly clips: THREE.AnimationClip[];
  readonly head: THREE.Object3D;
  readonly spine: THREE.Object3D;
  readonly tail: THREE.Object3D;
  readonly legs: THREE.Object3D[];
  readonly ears: THREE.Object3D[];
  readonly pivotHeight: number;
  private readonly coat: DogCoat;
  private readonly shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  profile: DogProfile;

  static async preload(breeds: DogBreedId[]): Promise<void> {
    const loader = new GLTFLoader();
    await Promise.all([...new Set(breeds)].map(async id => {
      if (models.has(id)) return;
      const asset = await loader.loadAsync(`${import.meta.env.BASE_URL}${id}-game.glb`);
      models.set(id, asset);
    }));
  }

  constructor(profile: DogProfile = ZIGGY, fullDetailDistance = 9) {
    this.profile = profile;
    const asset = models.get(profile.breedId)!;
    this.model = clone(asset.scene);
    this.clips = asset.animations;
    this.coat = new DogCoat(this.model, profile, fullDetailDistance);
    this.head = this.model.getObjectByName('Head')!;
    this.spine = this.model.getObjectByName('Spine')!;
    this.tail = this.model.getObjectByName('Tail')!;
    this.legs = ['FrontL', 'FrontR', 'BackL', 'BackR'].map(name => this.model.getObjectByName(name)!);
    this.ears = ['EarL', 'EarR'].map(name => this.model.getObjectByName(name)!);
    this.pivotHeight = this.spine.position.y * modelScale;
    this.model.rotation.y = Math.PI / 2;
    this.model.scale.setScalar(modelScale);
    this.model.position.y = -this.pivotHeight;
    this.body.position.y = this.pivotHeight;
    this.body.add(this.model);
    this.shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(profile.breedId === 'dachshund' ? 2.1 : 1.75, 1.08),
      new THREE.MeshBasicMaterial({ map: getContactShadowTexture(), transparent: true, depthWrite: false }),
    );
    this.shadow.rotation.x = -Math.PI / 2;
    this.shadow.position.y = 0.018;
    this.shadow.renderOrder = 1;
    this.group.scale.setScalar(profile.scale);
    this.group.add(this.shadow, this.body);
  }

  setAirHeight(height: number): void {
    this.shadow.position.y = 0.018 - height / this.profile.scale;
    this.shadow.material.opacity = 1 / (1 + height);
  }

  setAppearance(profile: DogProfile): void {
    this.profile = profile;
    this.group.scale.setScalar(profile.scale);
    this.coat.setColors(profile.colors);
  }

  dispose(): void {
    this.model.traverse(node => {
      if (node instanceof THREE.SkinnedMesh) node.skeleton.dispose();
    });
    this.coat.dispose();
    this.shadow.geometry.dispose();
    this.shadow.material.dispose();
  }
}