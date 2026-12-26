import * as THREE from 'three';
import type { Dog } from './Dog';
import { damp, clamp } from '../core/utils';

export type DogAction = 'idle' | 'walk' | 'sniff' | 'dig' | 'bark' | 'roll' | 'bow';

function copyPose(target: THREE.Object3D, source: THREE.Object3D): void {
  target.position.copy(source.position);
  target.quaternion.copy(source.quaternion);
  target.scale.copy(source.scale);
}

export class DogAnimator {
  private readonly dog: Dog;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clips: Record<string, THREE.AnimationAction>;
  private readonly pose: { bone: THREE.Object3D; transform: THREE.Object3D }[];
  private active?: THREE.AnimationAction;
  private time = 0;
  private speedFactor = 0;
  private lean = 0;
  private attention = 0;
  private hopTime = -1;
  action: DogAction = 'idle';
  private actionTime = 0;
  private actionDuration = 0;
  wagBoost = 0;
  rollLateral = 0;
  jumpProgress = 0;
  onActionEnd: ((action: DogAction) => void) | null = null;

  constructor(dog: Dog) {
    this.dog = dog;
    this.mixer = new THREE.AnimationMixer(dog.model);
    this.clips = Object.fromEntries(dog.clips.map(clip => [clip.name, this.mixer.clipAction(clip)]));
    this.pose = [dog.spine, dog.head, dog.tail, ...dog.legs, ...dog.ears].map(bone => ({
      bone, transform: bone.clone(false),
    }));
  }

  play(action: DogAction, duration: number): boolean {
    if ((this.busy && this.action !== 'bark') || this.hopTime >= 0) return false;
    this.action = action;
    this.actionTime = 0;
    this.actionDuration = duration;
    return true;
  }

  hop(): void {
    if (!this.busy && !this.jumpProgress && this.hopTime < 0) this.hopTime = 0;
  }

  get busy(): boolean {
    return this.action !== 'idle' && this.action !== 'walk';
  }

  resetAction(): void {
    this.action = 'idle';
    this.actionTime = 0;
    this.actionDuration = 0;
    this.rollLateral = 0;
    this.jumpProgress = 0;
    this.hopTime = -1;
  }

  update(dt: number, speed01: number, turn = 0, facingCamera = 0): void {
    this.time += dt;
    this.speedFactor = damp(this.speedFactor, speed01, 10, dt);
    this.wagBoost = Math.max(0, this.wagBoost - dt);
    if (this.busy) {
      this.actionTime += dt;
      if (this.actionTime >= this.actionDuration) {
        const finished = this.action;
        this.action = 'idle';
        this.onActionEnd?.(finished);
      }
    } else {
      this.action = this.speedFactor > 0.03 ? 'walk' : 'idle';
    }
    if (this.hopTime >= 0) {
      this.hopTime += dt;
      if (this.hopTime >= 0.852 || this.jumpProgress > 0) this.hopTime = -1;
    }
    const jumping = !this.busy && (this.jumpProgress > 0 || this.hopTime >= 0);
    const jump = this.hopTime >= 0 ? this.hopTime / 0.852 : clamp(this.jumpProgress, 0, 1);
    const progress = this.actionDuration ? clamp(this.actionTime / this.actionDuration, 0, 1) : 0;
    const motion = jumping ? 'Jump' : this.action === 'bow' ? 'Bow' : this.action !== 'walk' ? 'Idle'
      : this.speedFactor > 0.7 ? 'Bound' : 'Trot';
    this.animate(motion, dt, jumping ? jump : progress);
    this.lean = damp(this.lean, -clamp(turn * 0.21, -0.28, 0.28), 8, dt);
    this.attention = damp(this.attention, motion === 'Idle' && !this.busy ? facingCamera : 0, 7, dt);
    this.applyPose(progress, jumping ? jump : 0);
  }

  private animate(motion: string, dt: number, progress: number): void {
    for (const { bone, transform } of this.pose) copyPose(bone, transform);
    const next = this.clips[motion];
    if (this.active !== next) {
      this.active?.fadeOut(0.14);
      next.reset().play();
      if (this.active) next.fadeIn(0.14);
      this.active = next;
    }
    const cadence = this.dog.profile.breedId === 'dachshund' ? 1.56 : 1;
    next.timeScale = motion === 'Trot' ? clamp(this.speedFactor / 0.61, 0.53, 1.36) * cadence
      : motion === 'Bound' ? cadence : 1;
    if (motion === 'Jump' || motion === 'Bow') {
      next.paused = true;
      next.time = progress * next.getClip().duration;
    }
    this.mixer.update(dt);
    for (const { bone, transform } of this.pose) copyPose(transform, bone);
  }

  private applyPose(progress: number, jump: number): void {
    const { body, head, spine, tail, ears, legs, pivotHeight, profile } = this.dog;
    const { bodyWidth, legLength, earLength, tailFluff } = profile.build;
    spine.scale.x *= bodyWidth;
    head.scale.x /= bodyWidth;
    for (const leg of legs) leg.scale.z *= legLength;
    for (const ear of ears) ear.scale.z *= earLength;
    tail.scale.x *= tailFluff;
    tail.scale.z *= tailFluff;
    tail.rotateZ(this.wagBoost * 0.32 * Math.sin(this.time * 18));
    head.rotateX(-this.attention * 0.09);
    head.rotateY(-this.attention * 0.15);
    const pulse = Math.sin(progress * Math.PI);
    body.position.y = pivotHeight * legLength;
    body.rotation.x = this.lean;
    this.rollLateral = 0;
    if (this.action === 'sniff' || this.action === 'dig') {
      const digging = this.action === 'dig';
      const reach = pulse * (profile.breedId === 'dachshund' ? 0.68 : 1);
      const pitch = 0.26 * reach;
      const drop = 0.13 * reach;
      for (const leg of legs) {
        const shoulderDrop = drop - leg.position.y * Math.sin(pitch);
        leg.rotateX(-pitch);
        leg.scale.z -= shoulderDrop / (spine.position.y + leg.position.z);
      }
      spine.rotateX(pitch);
      spine.position.y -= drop;
      head.position.z -= 0.19 * reach;
      head.rotateX((digging ? 0.54 : 0.92) * reach);
      head.rotateZ(Math.sin(this.actionTime * 12) * 0.14 * pulse);
      if (digging) {
        const stroke = Math.sin(this.actionTime * 16) * 0.84;
        legs[0].rotateX((stroke - 0.56) * pulse);
        legs[1].rotateX((-stroke - 0.56) * pulse);
      }
    } else if (this.action === 'bark') {
      head.rotateX(-0.35 * pulse);
      spine.rotateX(-0.1 * pulse);
      body.position.y += 0.04 * pulse;
    } else if (this.action === 'roll') {
      body.rotation.x = progress * Math.PI * 2;
      body.position.y += (1.03 - pivotHeight) * pulse ** 2;
      this.rollLateral = pulse * 2.5;
    }
    let stretch = 1 + 0.082 * Math.sin(jump * Math.PI);
    if (this.hopTime >= 0) {
      const flight = clamp((this.hopTime - 0.085) / 0.642, 0, 1);
      body.position.y += 3.87 * flight * (1 - flight);
      stretch -= 0.14 * Math.sin(Math.PI * clamp(this.hopTime / 0.085, 0, 1));
      stretch -= 0.13 * Math.sin(Math.PI * clamp((this.hopTime - 0.727) / 0.125, 0, 1));
    }
    const width = 1 / Math.sqrt(stretch);
    body.scale.set(width, stretch, width);
  }
}