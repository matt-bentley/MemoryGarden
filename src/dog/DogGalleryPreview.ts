import * as THREE from 'three';
import { Dog } from './Dog';
import { DogAnimator } from './DogAnimator';
import { resolveDogProfile, type DogConfig } from './DogConfig';

/** Owns the disposable dog staged in the garden while the creator is open. */
export class DogGalleryPreview {
  private dog: Dog | null = null;
  private animator: DogAnimator | null = null;
  private position = new THREE.Vector3();
  private scene: THREE.Scene;
  private rotation = -0.68;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  show(config: DogConfig, worldPosition: THREE.Vector3): void {
    this.position.copy(worldPosition);
    this.rotation = -0.68;
    this.rebuild(config);
  }

  setConfig(config: DogConfig): void {
    if (!this.dog) return;
    if (config.breedId === this.dog.profile.breedId) this.dog.setAppearance(resolveDogProfile(config));
    else this.rebuild(config);
  }

  rotateBy(radians: number): void {
    this.rotation += radians;
  }

  update(dt: number, time: number, camera: THREE.PerspectiveCamera): void {
    if (!this.dog || !this.animator) return;
    this.animator.wagBoost = 0.35;
    this.animator.update(dt, 0);
    this.dog.group.rotation.y = this.rotation + Math.sin(time * 0.45) * 0.04;

    const scale = this.dog.profile.scale;
    const mobile = window.innerWidth <= 760 && innerHeight >= innerWidth;
    const distance = mobile ? 7.5 : 4;
    camera.position.set(this.position.x + distance * 0.96, this.position.y + 1.3, this.position.z + distance * 0.28);
    camera.lookAt(this.position.x, this.position.y + 0.79 * scale, this.position.z);
    camera.setViewOffset(innerWidth, innerHeight, mobile ? 0 : Math.min(240, innerWidth * 0.23),
      mobile ? innerHeight * 0.32 : 0, innerWidth, innerHeight);
  }

  portrait(renderer: THREE.WebGLRenderer, config: DogConfig): string {
    const studio = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 10);
    const dog = new Dog(resolveDogProfile(config));
    dog.group.scale.setScalar(1);
    const center = dog.head.getWorldPosition(new THREE.Vector3());
    center.y += 0.22;
    camera.position.copy(center).add(new THREE.Vector3(2.28, 0.2, 0.72));
    camera.lookAt(center);
    const key = new THREE.DirectionalLight('#ffedce', 2.6);
    key.position.set(4, 5, 3);
    studio.add(dog.group, key, new THREE.HemisphereLight('#fffaff', '#bf9469', 1.65));
    studio.background = new THREE.Color('#efe1bd');
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 128;
    const viewport = renderer.getViewport(new THREE.Vector4());
    renderer.setViewport(0, 0, 128, 128);
    renderer.render(studio, camera);
    const size = Math.round(128 * renderer.getPixelRatio());
    canvas.getContext('2d')!.drawImage(renderer.domElement, 0, renderer.domElement.height - size, size, size, 0, 0, 128, 128);
    renderer.setViewport(viewport);
    dog.dispose();
    return canvas.toDataURL();
  }

  hide(): void {
    if (!this.dog) return;
    this.scene.remove(this.dog.group);
    this.dog.dispose();
    this.dog = null;
    this.animator = null;
  }

  private rebuild(config: DogConfig): void {
    this.hide();
    this.dog = new Dog(resolveDogProfile(config));
    this.dog.group.position.copy(this.position);
    this.animator = new DogAnimator(this.dog);
    this.scene.add(this.dog.group);
  }
}