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
    this.rebuild(config);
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
    const mobile = window.innerWidth <= 760;
    const cameraPosition = this.position.clone().add(mobile
      ? new THREE.Vector3(5.8 * scale, 3.1 * scale, 5.9 * scale)
      : new THREE.Vector3(4.2 * scale, 2.45 * scale, 4.4 * scale));
    camera.position.lerp(cameraPosition, Math.min(1, dt * 8));
    camera.lookAt(
      this.position.x,
      this.position.y + (mobile ? -0.75 : 0.78 * scale),
      this.position.z,
    );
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