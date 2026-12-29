import * as THREE from 'three';
import { Dog } from './Dog';
import { DogAnimator } from './DogAnimator';
import { Input } from '../core/Input';
import { terrainHeight, dampAngle, damp, clamp, pondDepth } from '../core/utils';
import { CirclePlayBoundary, type PlayBoundary } from '../core/PlayBoundary';
import type { Playground } from '../world/Playground';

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
  position = new THREE.Vector3(3.5, terrainHeight(3.5, 6), 6);
  heading = 0.61;
  speed = 0;
  private moveTime = 0;
  private camYaw = this.heading;
  private camPos = new THREE.Vector3();
  private camTarget = new THREE.Vector3();
  private readonly cameraPoint = new THREE.Vector3();
  private colliders: { x: number; z: number; r: number }[];
  private readonly collisionRadius: number;
  private readonly camDist: number;
  private readonly camLookAtY: number;
  private boundary: PlayBoundary;
  private racePace = false;
  private verticalSpeed = 0;
  private airHeight = 0;
  private launchSpeed = 6.03;

  private readonly walkSpeed = 5.2;
  private readonly raceSpeed = 7.5;
  readonly maxSpeed = 8.5;
  playground?: Playground;
  freeJump = false;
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
    this.camDist = 5.25 * s;
    this.camLookAtY = 1.26 * s;
    this.camPos.set(
      this.position.x - Math.sin(this.camYaw) * this.camDist,
      this.position.y + 2.34 * s,
      this.position.z - Math.cos(this.camYaw) * this.camDist,
    );
    this.camTarget.set(this.position.x, this.position.y + this.camLookAtY, this.position.z);
  }

  hop(): void {
    if (this.animator.busy || this.animator.jumpProgress || this.animator.hopTime >= 0 || this.airHeight > 0) return;
    this.animator.hopTime = 0;
  }

  bounce(): void {
    if (this.animator.busy || this.airHeight > 0) return;
    this.verticalSpeed = this.launchSpeed = 10.8;
    this.animator.hopTime = 0.085;
    this.animator.wagBoost = 1.2;
  }

  private resetFlight(): void {
    this.verticalSpeed = this.airHeight = 0;
    this.animator.hopTime = -1;
    this.dog.setAirHeight(0);
  }

  private advanceFlight(dt: number): void {
    const phase = this.animator.hopTime;
    if (phase < 0) return;
    if (phase >= 0.727) {
      this.animator.hopTime = phase + dt >= 0.852 ? -1 : phase + dt;
      return;
    }
    if (phase < 0.085) {
      this.animator.hopTime += dt;
      if (this.animator.hopTime < 0.085) return;
      dt = this.animator.hopTime - 0.085;
      this.verticalSpeed = this.launchSpeed = 6.03;
    }
    const gravity = 18.8;
    this.airHeight += (this.verticalSpeed - gravity * dt / 2) * dt;
    this.verticalSpeed -= gravity * dt;
    this.animator.hopTime = 0.085 + 0.641 * clamp((1 - this.verticalSpeed / this.launchSpeed) / 2, 0, 1);
  }

  setBoundary(boundary: PlayBoundary, colliders = this.colliders): void {
    this.resetFlight();
    this.boundary = boundary;
    this.colliders = colliders;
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
    this.resetFlight();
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

  resetTo(position: THREE.Vector3, heading: number, camera: THREE.PerspectiveCamera): void {
    this.resetFlight();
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
    this.updateCamera(camera);
  }

  update(dt: number, input: Input, camera: THREE.PerspectiveCamera): void {
    const mx = input.moveX;
    const my = input.moveY;
    const mag = clamp(Math.hypot(mx, my), 0, 1);
    const moving = mag > 0.05 && !this.animator.busy;
    let turn = 0;

    if (moving) {
      this.moveTime += dt;
      // Ramp from walk to run after 2s of continuous movement
      const runT = this.racePace ? 1 : clamp((this.moveTime - 2.0) / 1.0, 0, 1);
      const runningSpeed = this.racePace ? this.raceSpeed : this.maxSpeed;
      const drag = 1 - pondDepth(this.position.x, this.position.z) * 1.15;
      const targetSpeed = (this.walkSpeed + (runningSpeed - this.walkSpeed) * runT) * mag * drag;
      // Move relative to camera yaw: up on stick = away from camera
      const targetHeading = Math.atan2(-mx, -my) + this.camYaw;
      const delta = targetHeading - this.heading;
      turn = Math.atan2(Math.sin(delta), Math.cos(delta));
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
    // Tree/bush colliders
    for (const c of this.colliders) {
      const d = Math.hypot(nx - c.x, nz - c.z);
      const minD = c.r + this.collisionRadius;
      if (d < minD && d > 0.001) {
        nx = c.x + ((nx - c.x) / d) * minD;
        nz = c.z + ((nz - c.z) / d) * minD;
      }
    }

    const surface = this.surfaceOverride?.(nx, nz, dt) ?? null;
    if (surface || (!this.playground && !this.freeJump)) {
      this.resetFlight();
      this.position.set(nx, surface?.y ?? terrainHeight(nx, nz), nz);
    } else {
      this.moveOnGround(nx, nz, dt);
    }

    this.dog.group.position.copy(this.position);
    this.dog.group.rotation.y = this.heading - Math.PI / 2; // model faces +X
    this.dog.group.rotation.z = dampAngle(this.dog.group.rotation.z, surface?.pitch ?? 0, surface ? 26 : 12, dt);
    this.animator.jumpProgress = surface?.jumpProgress ?? 0;

    const facingCamera = Math.max(0, -Math.cos(this.heading - this.camYaw));
    this.animator.update(dt, this.speed / this.maxSpeed, turn, facingCamera);

    // Sideways scoot during roll (perpendicular to heading)
    if (this.animator.rollLateral) {
      this.position.x -= Math.cos(this.heading) * this.animator.rollLateral * dt;
      this.position.z += Math.sin(this.heading) * this.animator.rollLateral * dt;
      this.resolvePosition();
      const rollSurface = this.surfaceOverride?.(this.position.x, this.position.z, dt) ?? null;
      if (rollSurface) this.position.y = rollSurface.y;
      else this.moveOnGround(this.position.x, this.position.z, 0);
      this.dog.group.position.copy(this.position);
    }

    // ---------- Camera follow ----------
    // Yaw drifts to sit behind the dog while moving
    if (moving && this.speed > 1) {
      this.camYaw = dampAngle(this.camYaw, this.heading, 1.6, dt);
    }
    this.updateCamera(camera, dt);
  }

  private moveOnGround(x: number, z: number, dt: number): void {
    const previousHeight = this.airHeight;
    this.advanceFlight(dt);
    const feet = this.position.y + this.airHeight - previousHeight;
    const contact = this.playground?.resolve(x, z, Math.max(this.position.y, feet), this.collisionRadius);
    const floor = contact?.floor ?? terrainHeight(x, z);
    const falling = this.position.y - floor > 0.18 && !this.animator.busy;
    if (contact?.underLog) {
      this.resetFlight();
    } else if (feet > floor && (this.verticalSpeed !== 0 || previousHeight > 0 || falling)) {
      this.airHeight = feet - floor;
      if (this.animator.hopTime < 0 || this.animator.hopTime >= 0.727) this.animator.hopTime = 0.41;
    } else if (this.verticalSpeed < 0 || previousHeight > 0) {
      this.airHeight = this.verticalSpeed = 0;
      this.animator.hopTime = 0.727;
    } else {
      this.airHeight = 0;
    }
    this.position.set(contact?.x ?? x, floor + this.airHeight, contact?.z ?? z);
    this.dog.setAirHeight(this.airHeight);
  }

  private updateCamera(camera: THREE.PerspectiveCamera, dt?: number): void {
    const followY = this.position.y - Math.min(this.airHeight, 0.85);
    const portrait = clamp((1.15 - camera.aspect) / 0.55, 0, 1);
    const camDist = this.camDist * (1 + portrait * 0.16);
    const camHeight = (2.34 + portrait * 0.45 + this.speed * 0.06) * this.dog.profile.scale;
    const shoulder = this.racePace ? 0 : (0.55 - portrait * 0.15) * this.dog.profile.scale;
    const behindX = this.position.x - Math.sin(this.camYaw) * camDist + Math.cos(this.camYaw) * shoulder;
    const behindZ = this.position.z - Math.cos(this.camYaw) * camDist - Math.sin(this.camYaw) * shoulder;
    const groundY = terrainHeight(behindX, behindZ);
    this.cameraPoint.set(behindX, Math.max(followY + camHeight, groundY + 1.6), behindZ);
    this.camPos.lerp(this.cameraPoint, dt === undefined ? 1 : damp(0, 1, 4, dt));

    const lookAhead = 0.35 * this.dog.profile.scale;
    this.cameraPoint.set(
      this.position.x + Math.sin(this.camYaw) * lookAhead,
      followY + this.camLookAtY,
      this.position.z + Math.cos(this.camYaw) * lookAhead,
    );
    this.camTarget.lerp(this.cameraPoint, dt === undefined ? 1 : damp(0, 1, 8, dt));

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
