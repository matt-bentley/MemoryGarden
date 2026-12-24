import * as THREE from 'three';
import { Dog } from './Dog';
import { DogAnimator } from './DogAnimator';
import { Input } from '../core/Input';
import { terrainHeight, dampAngle, damp, clamp } from '../core/utils';
import { CirclePlayBoundary, type PlayBoundary } from '../core/PlayBoundary';

export interface DogSurfaceOverride {
  y: number;
  pitch: number;
  jumpProgress?: number;
}

export interface DogControllerState {
  position: THREE.Vector3;
  heading: number;
  speed: number;
  cameraYaw: number;
  cameraPosition: THREE.Vector3;
  cameraTarget: THREE.Vector3;
}

/** Camera-relative movement, terrain following, collision, smooth follow camera. */
export class DogController {
  dog: Dog;
  animator: DogAnimator;
  position = new THREE.Vector3(0, 0, 6);
  heading = Math.PI * 0.32; // open toward the path and companion
  speed = 0;
  private moveTime = 0;
  private camYaw = this.heading;
  private camPos = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private colliders: { x: number; z: number; r: number }[];
  private readonly collisionRadius: number;
  private readonly camDist: number;
  private readonly camLookAtY: number;
  private boundary: PlayBoundary;
  private racePace = false;

  private readonly walkSpeed = 5.2;
  private readonly raceSpeed = 7.5;
  readonly maxSpeed = 8.5;
  surfaceOverride: ((x: number, z: number, dt: number) => DogSurfaceOverride | null) | null = null;

  constructor(
    dog: Dog,
    colliders: { x: number; z: number; r: number }[],
    boundary: PlayBoundary = new CirclePlayBoundary(),
  ) {
    this.dog = dog;
    this.animator = new DogAnimator(dog);
    this.colliders = colliders;
    this.boundary = boundary;
    const s = dog.profile.scale;
    this.collisionRadius = 0.35 * s;
    this.camDist = 5.7 * s;
    this.camLookAtY = 1.1 * s;
    this.camPos.set(
      this.position.x - Math.sin(this.camYaw) * this.camDist,
      this.position.y + 3 * s,
      this.position.z - Math.cos(this.camYaw) * this.camDist,
    );
    this.camTarget.set(this.position.x, this.position.y + this.camLookAtY, this.position.z);
  }

  setBoundary(boundary: PlayBoundary): void {
    this.boundary = boundary;
    this.resolvePosition();
    this.syncModelToPosition();
  }

  setRacePace(enabled: boolean): void {
    this.racePace = enabled;
    this.moveTime = enabled ? 3 : 0;
    if (!enabled) this.speed = Math.min(this.speed, this.walkSpeed);
  }

  captureState(): DogControllerState {
    return {
      position: this.position.clone(),
      heading: this.heading,
      speed: this.speed,
      cameraYaw: this.camYaw,
      cameraPosition: this.camPos.clone(),
      cameraTarget: this.camTarget.clone(),
    };
  }

  restoreState(state: DogControllerState): void {
    this.position.copy(state.position);
    this.heading = state.heading;
    this.speed = state.speed;
    this.camYaw = state.cameraYaw;
    this.camPos.copy(state.cameraPosition);
    this.camTarget.copy(state.cameraTarget);
    this.resolvePosition();
    this.position.y = terrainHeight(this.position.x, this.position.z);
    this.syncModelToPosition();
  }

  resetTo(position: THREE.Vector3, heading: number): void {
    this.position.copy(position);
    this.heading = heading;
    this.camYaw = heading;
    this.speed = 0;
    this.moveTime = this.racePace ? 3 : 0;
    this.animator.jumpProgress = 0;
    this.dog.group.rotation.z = 0;
    this.resolvePosition();
    this.position.y = terrainHeight(this.position.x, this.position.z);
    this.syncModelToPosition();
  }

  update(dt: number, input: Input, camera: THREE.PerspectiveCamera): void {
    const mx = input.moveX;
    const my = input.moveY;
    const mag = clamp(Math.hypot(mx, my), 0, 1);
    const moving = mag > 0.05 && !this.animator.busy;

    if (moving) {
      this.moveTime += dt;
      // Ramp from walk to run after 2s of continuous movement
      const runT = this.racePace ? 1 : clamp((this.moveTime - 2.0) / 1.0, 0, 1);
      const runningSpeed = this.racePace ? this.raceSpeed : this.maxSpeed;
      const targetSpeed = (this.walkSpeed + (runningSpeed - this.walkSpeed) * runT) * mag;
      // Move relative to camera yaw: up on stick = away from camera
      const targetHeading = Math.atan2(-mx, -my) + this.camYaw;
      this.heading = dampAngle(this.heading, targetHeading, 10, dt);
      this.speed = this.racePace ? targetSpeed : damp(this.speed, targetSpeed, 6, dt);
    } else {
      this.moveTime = 0;
      this.speed = damp(this.speed, 0, 8, dt);
    }

    // Integrate position
    let nx = this.position.x + Math.sin(this.heading) * this.speed * dt;
    let nz = this.position.z + Math.cos(this.heading) * this.speed * dt;

    const bounded = this.boundary.clampPoint(nx, nz, this.collisionRadius);
    nx = bounded.x;
    nz = bounded.z;
    // Pond is a no-go (paws stay dry)
    const pondDist = Math.hypot(nx - 14, nz + 13);
    if (pondDist < 7.6) {
      const pushX = (nx - 14) / pondDist;
      const pushZ = (nz + 13) / pondDist;
      nx = 14 + pushX * 7.6;
      nz = -13 + pushZ * 7.6;
    }
    // Tree/bush colliders
    for (const c of this.colliders) {
      const d = Math.hypot(nx - c.x, nz - c.z);
      const minD = c.r + this.collisionRadius;
      if (d < minD && d > 0.001) {
        nx = c.x + ((nx - c.x) / d) * minD;
        nz = c.z + ((nz - c.z) / d) * minD;
      }
    }

    this.position.x = nx;
    this.position.z = nz;
    const surface = this.surfaceOverride?.(nx, nz, dt) ?? null;
    this.position.y = surface?.y ?? terrainHeight(nx, nz);

    this.dog.group.position.copy(this.position);
    this.dog.group.rotation.y = this.heading - Math.PI / 2; // model faces +X
    this.dog.group.rotation.z = dampAngle(this.dog.group.rotation.z, surface?.pitch ?? 0, surface ? 26 : 12, dt);
    this.animator.jumpProgress = surface?.jumpProgress ?? 0;

    this.animator.update(dt, this.speed / this.maxSpeed);

    // Sideways scoot during roll (perpendicular to heading)
    if (this.animator.rollLateral) {
      this.position.x -= Math.cos(this.heading) * this.animator.rollLateral * dt;
      this.position.z += Math.sin(this.heading) * this.animator.rollLateral * dt;
      this.resolvePosition();
      const rollSurface = this.surfaceOverride?.(this.position.x, this.position.z, dt) ?? null;
      this.position.y = rollSurface?.y ?? terrainHeight(this.position.x, this.position.z);
      this.dog.group.position.copy(this.position);
    }

    // ---------- Camera follow ----------
    // Yaw drifts to sit behind the dog while moving
    if (moving && this.speed > 1) {
      this.camYaw = dampAngle(this.camYaw, this.heading, 1.6, dt);
    }
    const portrait = clamp((1.15 - camera.aspect) / 0.55, 0, 1);
    const camDist = this.camDist * (1 + portrait * 0.16);
    const camHeight = (3 + portrait * 0.4) * this.dog.profile.scale;
    const shoulder = (0.55 - portrait * 0.15) * this.dog.profile.scale;
    const behindX = this.position.x - Math.sin(this.camYaw) * camDist + Math.cos(this.camYaw) * shoulder;
    const behindZ = this.position.z - Math.cos(this.camYaw) * camDist - Math.sin(this.camYaw) * shoulder;
    const groundY = terrainHeight(behindX, behindZ);
    const desired = new THREE.Vector3(behindX, Math.max(this.position.y + camHeight, groundY + 1.6), behindZ);
    this.camPos.x = damp(this.camPos.x, desired.x, 4, dt);
    this.camPos.y = damp(this.camPos.y, desired.y, 4, dt);
    this.camPos.z = damp(this.camPos.z, desired.z, 4, dt);

    const lookAhead = 0.35 * this.dog.profile.scale;
    const lookAt = new THREE.Vector3(
      this.position.x + Math.sin(this.camYaw) * lookAhead,
      this.position.y + this.camLookAtY,
      this.position.z + Math.cos(this.camYaw) * lookAhead,
    );
    this.camTarget.x = damp(this.camTarget.x, lookAt.x, 8, dt);
    this.camTarget.y = damp(this.camTarget.y, lookAt.y, 8, dt);
    this.camTarget.z = damp(this.camTarget.z, lookAt.z, 8, dt);

    camera.position.copy(this.camPos);
    camera.lookAt(this.camTarget);
  }

  private resolvePosition(): void {
    let nx = this.position.x;
    let nz = this.position.z;

    for (let pass = 0; pass < 3; pass++) {
      const bounded = this.boundary.clampPoint(nx, nz, this.collisionRadius);
      nx = bounded.x;
      nz = bounded.z;

      const pondDist = Math.hypot(nx - 14, nz + 13);
      if (pondDist < 7.6) {
        const pushX = pondDist > 0.001 ? (nx - 14) / pondDist : 1;
        const pushZ = pondDist > 0.001 ? (nz + 13) / pondDist : 0;
        nx = 14 + pushX * 7.6;
        nz = -13 + pushZ * 7.6;
      }

      for (const collider of this.colliders) {
        const distance = Math.hypot(nx - collider.x, nz - collider.z);
        const minDistance = collider.r + this.collisionRadius;
        if (distance < minDistance && distance > 0.001) {
          nx = collider.x + ((nx - collider.x) / distance) * minDistance;
          nz = collider.z + ((nz - collider.z) / distance) * minDistance;
        }
      }
    }

    this.position.x = nx;
    this.position.z = nz;
  }

  private syncModelToPosition(): void {
    this.dog.group.position.copy(this.position);
    this.dog.group.rotation.y = this.heading - Math.PI / 2;
  }
}
