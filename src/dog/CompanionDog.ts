import * as THREE from 'three';
import { silkRibbon } from '../world/Surfaces';
import { Dog, type DogProfile } from './Dog';
import { DogAnimator, type DogAction } from './DogAnimator';
import { terrainHeight, damp, dampAngle, pondDepth } from '../core/utils';
import { CirclePlayBoundary, type PlayBoundary } from '../core/PlayBoundary';

type NpcState = 'idle' | 'wander' | 'pose' | 'react' | 'approach' | 'flee';

interface CompanionControlSnapshot {
  position: THREE.Vector3;
  heading: number;
  home: THREE.Vector3;
  state: NpcState;
}

const CUTE_POSES: { action: DogAction; duration: number }[] = [
  { action: 'bow', duration: 1.1 },
  { action: 'sniff', duration: 1.5 },
  { action: 'roll', duration: 1.1 },
  { action: 'bark', duration: 0.5 },
];

const WANDER_SPEED = 2;
const WANDER_RADIUS = 4;
const REACT_DIST = 4;
const APPROACH_SPEED = 5;
const APPROACH_DIST = 1.8;
const APPROACH_TIMEOUT = 20;
const IDLE_MIN = 3;
const IDLE_MAX = 6;
const FLEE_SPEED = 8.5;
const FLEE_RETARGET = 3;
const FLEE_TARGET_ATTEMPTS = 16;
const FLEE_MIN_TARGET_DIST = 10;
const FLEE_MAX_TARGET_DIST = 18;
const FLEE_TARGET_CLEARANCE = 1.1;
const FLEE_AVOID_LOOKAHEAD = 3.2;
const FLEE_AVOID_MARGIN = 1.25;
const FLEE_AVOID_STRENGTH = 2.4;
const FLEE_STUCK_TIME = 0.45;
const FLEE_STUCK_PROGRESS = 0.35;

/**
 * An NPC companion dog that wanders a small area doing cute poses.
 * Reacts (faces + wags) when the player dog is nearby.
 */
export class CompanionDog {
  readonly dog: Dog;
  private chaseRibbon = silkRibbon(0.88, 0.155, '#ed532f');
  readonly animator: DogAnimator;
  readonly position = new THREE.Vector3();
  heading = 0;

  private state: NpcState = 'idle';
  private stateTimer = 0;
  private stateDuration = 4;

  private homePos = new THREE.Vector3();
  private wanderTarget = new THREE.Vector3();

  private colliders: { x: number; z: number; r: number }[];
  private collisionRadius: number;
  private boundary: PlayBoundary;
  private poseIndex = 0;
  private fleeTarget = new THREE.Vector3();
  private fleeRetargetTimer = 0;
  private fleeStuckTimer = 0;
  private interactionHint: THREE.Sprite;
  private interactionHintTarget = false;
  private interactionHintAmount = 0;
  private controlSnapshot: CompanionControlSnapshot | null = null;
  /** Called when the companion barks — set by Game to play woof sound. */
  onBark: (() => void) | null = null;

  get group(): THREE.Group {
    return this.dog.group;
  }

  constructor(
    profile: DogProfile,
    colliders: { x: number; z: number; r: number }[],
    spawnPos: THREE.Vector3,
    boundary: PlayBoundary = new CirclePlayBoundary(),
  ) {
    this.dog = new Dog(profile);
    this.animator = new DogAnimator(this.dog);
    this.interactionHint = this.buildInteractionHint();
    this.dog.group.add(this.interactionHint);
    this.chaseRibbon.position.set(0.18, 0.39, 0);
    this.chaseRibbon.rotation.y = Math.PI;
    this.chaseRibbon.visible = false;
    this.dog.body.add(this.chaseRibbon);
    this.colliders = colliders;
    this.boundary = boundary;
    this.collisionRadius = 0.35 * profile.scale;

    this.position.copy(spawnPos);
    this.applyCollision();
    this.position.y = terrainHeight(this.position.x, this.position.z);
    this.homePos.copy(this.position);

    this.dog.group.position.copy(this.position);

    this.animator.onActionEnd = (action) => {
      if (action === 'bark') this.onBark?.();
      this.transitionTo('idle');
    };

    // Start with a random idle duration
    this.stateDuration = IDLE_MIN + Math.random() * (IDLE_MAX - IDLE_MIN);
  }

  /** Set where the companion considers "home" for wander radius. */
  setHome(pos: THREE.Vector3): void {
    this.homePos.set(pos.x, 0, pos.z);
  }

  setBoundary(boundary: PlayBoundary): void {
    this.boundary = boundary;
    this.applyCollision();
  }

  get isRaceControlled(): boolean {
    return this.controlSnapshot !== null;
  }

  beginRaceControl(position: THREE.Vector3, heading: number): void {
    if (!this.controlSnapshot) {
      this.controlSnapshot = {
        position: this.position.clone(),
        heading: this.heading,
        home: this.homePos.clone(),
        state: this.state,
      };
    }
    this.animator.resetAction();
    this.interactionHintTarget = false;
    this.setControlledPose(0, position, heading, 0, 0, 0);
  }

  updateRaceControl(
    dt: number,
    position: THREE.Vector3,
    heading: number,
    pitch: number,
    jumpProgress: number,
    speed01: number,
  ): void {
    if (!this.controlSnapshot) return;
    this.setControlledPose(dt, position, heading, pitch, jumpProgress, speed01);
  }

  endRaceControl(): void {
    const snapshot = this.controlSnapshot;
    if (!snapshot) return;
    this.controlSnapshot = null;
    this.animator.resetAction();
    this.position.copy(snapshot.position);
    this.heading = snapshot.heading;
    this.homePos.copy(snapshot.home);
    this.state = 'idle';
    this.stateTimer = 0;
    this.stateDuration = IDLE_MIN + Math.random() * (IDLE_MAX - IDLE_MIN);
    this.position.y = terrainHeight(this.position.x, this.position.z);
    this.dog.group.position.copy(this.position);
    this.dog.group.rotation.set(0, this.heading - Math.PI / 2, 0);
  }

  comeToPlayer(): void {
    if (this.isRaceControlled || this.state === 'flee') return;
    this.animator.resetAction();
    this.transitionTo('approach');
  }

  /** Begin fleeing from the player (used by tag game). */
  startFlee(playerPos: THREE.Vector3): void {
    this.chaseRibbon.visible = true;
    this.transitionTo('flee');
    this.pickFleeTarget(playerPos);
  }

  /** Stop fleeing and return to idle (used by tag game). */
  stopFlee(): void {
    this.chaseRibbon.visible = false;
    this.transitionTo('idle');
  }

  setInteractionHintVisible(visible: boolean): void {
    this.interactionHintTarget = visible;
  }

  dispose(): void {
    const material = this.interactionHint.material;
    material.map?.dispose();
    material.dispose();
    this.chaseRibbon.geometry.dispose();
    const fabric = this.chaseRibbon.material;
    if (!Array.isArray(fabric)) fabric.dispose();
    this.dog.dispose();
  }

  update(dt: number, time: number, playerPos: THREE.Vector3): void {
    if (this.controlSnapshot) {
      this.updateInteractionHint(dt, time);
      return;
    }
    const distToPlayer = Math.hypot(
      this.position.x - playerPos.x,
      this.position.z - playerPos.z,
    );

    // --- Player proximity reaction ---
    if (this.state === 'approach' && (distToPlayer <= APPROACH_DIST || this.stateTimer >= APPROACH_TIMEOUT)) {
      this.transitionTo('idle');
    }
    if (distToPlayer < REACT_DIST && this.state !== 'pose' && this.state !== 'flee' && this.state !== 'approach') {
      if (this.state !== 'react') {
        this.transitionTo('react');
      }
      // Face the player
      const toPlayerAngle = Math.atan2(
        playerPos.x - this.position.x,
        playerPos.z - this.position.z,
      );
      this.heading = dampAngle(this.heading, toPlayerAngle, 5, dt);
      this.animator.wagBoost = Math.max(this.animator.wagBoost, 0.8);
    } else if (this.state === 'react') {
      // Player walked away, return to idle
      this.transitionTo('idle');
    }

    // --- State machine ---
    this.stateTimer += dt;

    switch (this.state) {
      case 'idle':
        if (this.stateTimer >= this.stateDuration) {
          // Alternate between wander and pose
          if (Math.random() < 0.6) {
            this.transitionTo('wander');
          } else {
            this.transitionTo('pose');
          }
        }
        break;

      case 'wander': {
        const dx = this.wanderTarget.x - this.position.x;
        const dz = this.wanderTarget.z - this.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.5 || this.stateTimer > 6) {
          // Arrived or timed out
          this.transitionTo(Math.random() < 0.5 ? 'pose' : 'idle');
        } else {
          // Walk toward target
          const targetHeading = Math.atan2(dx, dz);
          this.heading = dampAngle(this.heading, targetHeading, 6, dt);
          const stride = WANDER_SPEED * dt * (1 - pondDepth(this.position.x, this.position.z) * 1.15);
          const moveX = Math.sin(this.heading) * stride;
          const moveZ = Math.cos(this.heading) * stride;
          this.position.x += moveX;
          this.position.z += moveZ;
          this.applyCollision();
        }
        break;
      }

      case 'pose':
        // Pose is driven by animator; onActionEnd transitions back to idle
        break;

      case 'react':
        // Reaction is handled above in the proximity section
        break;

      case 'approach': {
        const direction = this.steerDirection(
          (playerPos.x - this.position.x) / distToPlayer,
          (playerPos.z - this.position.z) / distToPlayer,
          Math.min(FLEE_AVOID_LOOKAHEAD, distToPlayer - APPROACH_DIST),
        );
        this.heading = dampAngle(this.heading, Math.atan2(direction.x, direction.z), 9, dt);
        const stride = APPROACH_SPEED * dt * (1 - pondDepth(this.position.x, this.position.z) * 1.15);
        this.position.x += Math.sin(this.heading) * stride;
        this.position.z += Math.cos(this.heading) * stride;
        this.applyCollision();
        break;
      }

      case 'flee': {
        this.fleeRetargetTimer += dt;
        let targetOffsetX = this.fleeTarget.x - this.position.x;
        let targetOffsetZ = this.fleeTarget.z - this.position.z;
        let targetDist = Math.hypot(targetOffsetX, targetOffsetZ);

        // Retarget periodically or when close to current target
        if (targetDist < 2 || this.fleeRetargetTimer >= FLEE_RETARGET || this.clearanceAt(this.fleeTarget.x, this.fleeTarget.z) < 0) {
          this.pickFleeTarget(playerPos);
          targetOffsetX = this.fleeTarget.x - this.position.x;
          targetOffsetZ = this.fleeTarget.z - this.position.z;
          targetDist = Math.hypot(targetOffsetX, targetOffsetZ);
        }

        const desiredX = targetDist > 0.001 ? targetOffsetX / targetDist : Math.sin(this.heading);
        const desiredZ = targetDist > 0.001 ? targetOffsetZ / targetDist : Math.cos(this.heading);
        const steer = this.steerDirection(desiredX, desiredZ, FLEE_AVOID_LOOKAHEAD);
        const targetHeading = Math.atan2(steer.x, steer.z);
        this.heading = dampAngle(this.heading, targetHeading, 4, dt);
        const beforeX = this.position.x;
        const beforeZ = this.position.z;
        const stride = FLEE_SPEED * dt * (1 - pondDepth(this.position.x, this.position.z) * 1.15);
        this.position.x += Math.sin(this.heading) * stride;
        this.position.z += Math.cos(this.heading) * stride;
        this.applyCollision();

        const moved = Math.hypot(this.position.x - beforeX, this.position.z - beforeZ);
        if (targetDist > 2 && moved < FLEE_SPEED * dt * FLEE_STUCK_PROGRESS) {
          this.fleeStuckTimer += dt;
          if (this.fleeStuckTimer >= FLEE_STUCK_TIME) {
            this.pickFleeTarget(playerPos);
          }
        } else {
          this.fleeStuckTimer = 0;
        }
        break;
      }
    }

    // Terrain follow
    this.position.y = terrainHeight(this.position.x, this.position.z);

    // Sync three.js group
    this.dog.group.position.copy(this.position);
    this.dog.group.rotation.y = this.heading - Math.PI / 2; // model faces +X

    // Update animator — pass speed when moving
    const speed = this.state === 'flee' ? FLEE_SPEED
      : this.state === 'approach' ? APPROACH_SPEED
      : this.state === 'wander' ? WANDER_SPEED : 0;
    this.animator.update(dt, speed / FLEE_SPEED);
    if (this.chaseRibbon.visible) {
      this.chaseRibbon.rotation.y = Math.PI + 0.31 * Math.sin(time * 9);
      this.chaseRibbon.rotation.z = 0.47 + 0.1 * Math.sin(time * 14);
    }

    // Sideways scoot during roll
    if (this.animator.rollLateral) {
      this.position.x -= Math.cos(this.heading) * this.animator.rollLateral * dt;
      this.position.z += Math.sin(this.heading) * this.animator.rollLateral * dt;
      this.position.y = terrainHeight(this.position.x, this.position.z);
      this.dog.group.position.copy(this.position);
    }

    this.updateInteractionHint(dt, time);
  }

  private updateInteractionHint(dt: number, time: number): void {
    this.interactionHintAmount = damp(
      this.interactionHintAmount,
      this.interactionHintTarget ? 1 : 0,
      8,
      dt,
    );
    this.interactionHint.visible = this.interactionHintAmount > 0.015;
    this.interactionHint.material.opacity = this.interactionHintAmount;
    const pop = 0.82 + this.interactionHintAmount * 0.18;
    const inverseDogScale = 1 / this.dog.profile.scale;
    this.interactionHint.scale.set(
      0.86 * inverseDogScale * pop,
      0.61 * inverseDogScale * pop,
      1,
    );
    this.interactionHint.position.set(
      0,
      1.65 + (0.7 + Math.sin(time * 2.8) * 0.07) * inverseDogScale,
      0,
    );
  }

  private setControlledPose(
    dt: number,
    position: THREE.Vector3,
    heading: number,
    pitch: number,
    jumpProgress: number,
    speed01: number,
  ): void {
    this.position.copy(position);
    this.heading = heading;
    this.dog.group.position.copy(position);
    this.dog.group.rotation.y = heading - Math.PI / 2;
    this.dog.group.rotation.z = pitch;
    this.animator.jumpProgress = jumpProgress;
    this.animator.update(dt, speed01);
  }

  private buildInteractionHint(): THREE.Sprite {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 180;
    const context = canvas.getContext('2d')!;

    context.shadowColor = 'rgba(79, 51, 29, 0.22)';
    context.shadowBlur = 10;
    context.shadowOffsetY = 5;
    context.fillStyle = '#fff8e7';
    context.strokeStyle = '#8b6644';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(50, 104);
    context.bezierCurveTo(32, 94, 35, 68, 57, 59);
    context.bezierCurveTo(56, 35, 82, 22, 105, 36);
    context.bezierCurveTo(121, 14, 159, 18, 169, 43);
    context.bezierCurveTo(196, 37, 219, 57, 211, 82);
    context.bezierCurveTo(231, 101, 211, 126, 186, 122);
    context.bezierCurveTo(171, 142, 139, 141, 126, 126);
    context.bezierCurveTo(105, 143, 76, 136, 70, 119);
    context.bezierCurveTo(60, 120, 52, 114, 50, 104);
    context.closePath();
    context.fill();
    context.stroke();

    context.shadowColor = 'transparent';
    context.fillStyle = '#fff8e7';
    context.strokeStyle = '#8b6644';
    context.lineWidth = 3;
    context.beginPath();
    context.arc(73, 133, 13, 0, Math.PI * 2);
    context.fill();
    context.stroke();
    context.beginPath();
    context.arc(52, 154, 7, 0, Math.PI * 2);
    context.fill();
    context.stroke();

    context.fillStyle = '#d78a37';
    context.beginPath();
    context.ellipse(128, 82, 21, 18, 0, 0, Math.PI * 2);
    context.fill();
    for (const [x, y] of [[105, 59], [122, 53], [140, 53], [157, 61]]) {
      context.beginPath();
      context.arc(x, y, 8, 0, Math.PI * 2);
      context.fill();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.visible = false;
    return sprite;
  }

  private transitionTo(next: NpcState): void {
    this.state = next;
    this.stateTimer = 0;

    switch (next) {
      case 'idle':
        this.stateDuration = IDLE_MIN + Math.random() * (IDLE_MAX - IDLE_MIN);
        break;

      case 'wander':
        this.pickWanderTarget();
        this.stateDuration = 8; // safety timeout
        break;

      case 'pose': {
        const pose = CUTE_POSES[this.poseIndex % CUTE_POSES.length];
        this.poseIndex++;
        if (!this.animator.play(pose.action, pose.duration)) {
          // Animator busy, just go idle
          this.state = 'idle';
          this.stateDuration = 2;
        }
        break;
      }

      case 'react':
        this.stateDuration = Infinity; // stays until player leaves
        break;

      case 'flee':
        this.fleeRetargetTimer = 0;
        this.fleeStuckTimer = 0;
        this.stateDuration = Infinity; // controlled externally by TagGame
        break;
    }
  }

  private pickFleeTarget(playerPos: THREE.Vector3): void {
    this.fleeRetargetTimer = 0;
    this.fleeStuckTimer = 0;
    const awayAngle = Math.atan2(
      this.position.x - playerPos.x,
      this.position.z - playerPos.z,
    );

    let bestTargetX = this.position.x + Math.sin(awayAngle) * FLEE_MIN_TARGET_DIST;
    let bestTargetZ = this.position.z + Math.cos(awayAngle) * FLEE_MIN_TARGET_DIST;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < FLEE_TARGET_ATTEMPTS; attempt++) {
      const spread = (Math.random() - 0.5) * Math.PI * 1.25;
      const angle = awayAngle + spread;
      const radius = FLEE_MIN_TARGET_DIST + Math.random() * (FLEE_MAX_TARGET_DIST - FLEE_MIN_TARGET_DIST);
      let targetX = this.position.x + Math.sin(angle) * radius;
      let targetZ = this.position.z + Math.cos(angle) * radius;
      const boundedTarget = this.boundary.clampPoint(targetX, targetZ, 3);
      targetX = boundedTarget.x;
      targetZ = boundedTarget.z;

      const clearance = this.clearanceAt(targetX, targetZ);
      if (clearance <= 0) continue;

      const playerDist = Math.hypot(targetX - playerPos.x, targetZ - playerPos.z);
      const currentDist = Math.hypot(targetX - this.position.x, targetZ - this.position.z);
      const clearBonus = clearance >= FLEE_TARGET_CLEARANCE ? 20 : 0;
      const score = playerDist + currentDist * 0.35 + clearance * 4 + clearBonus - Math.abs(spread) * 0.8;
      if (score > bestScore) {
        bestScore = score;
        bestTargetX = targetX;
        bestTargetZ = targetZ;
      }
    }

    const boundedBestTarget = this.boundary.clampPoint(bestTargetX, bestTargetZ, 3);
    bestTargetX = boundedBestTarget.x;
    bestTargetZ = boundedBestTarget.z;
    this.fleeTarget.set(bestTargetX, 0, bestTargetZ);
  }

  private steerDirection(desiredX: number, desiredZ: number, lookahead: number): { x: number; z: number } {
    let steerX = desiredX;
    let steerZ = desiredZ;
    const aheadX = this.position.x + desiredX * lookahead;
    const aheadZ = this.position.z + desiredZ * lookahead;

    const addAvoidance = (centerX: number, centerZ: number, radius: number): void => {
      const offsetX = aheadX - centerX;
      const offsetZ = aheadZ - centerZ;
      const distance = Math.hypot(offsetX, offsetZ);
      if (distance >= radius || distance <= 0.001) return;
      const force = ((radius - distance) / radius) * FLEE_AVOID_STRENGTH;
      steerX += (offsetX / distance) * force;
      steerZ += (offsetZ / distance) * force;
    };

    for (const collider of this.colliders) {
      addAvoidance(collider.x, collider.z, collider.r + this.collisionRadius + FLEE_AVOID_MARGIN);
    }

    const boundaryClearance = this.boundary.clearanceAt(aheadX, aheadZ, 2.4);
    if (boundaryClearance < 0) {
      const boundedAhead = this.boundary.clampPoint(aheadX, aheadZ, 2.4);
      const correctionX = boundedAhead.x - aheadX;
      const correctionZ = boundedAhead.z - aheadZ;
      const correctionDistance = Math.hypot(correctionX, correctionZ);
      if (correctionDistance > 0.001) {
        const force = (-boundaryClearance / FLEE_AVOID_LOOKAHEAD) * FLEE_AVOID_STRENGTH;
        steerX += (correctionX / correctionDistance) * force;
        steerZ += (correctionZ / correctionDistance) * force;
      }
    }

    const steerLength = Math.hypot(steerX, steerZ);
    if (steerLength <= 0.001) return { x: desiredX, z: desiredZ };
    return { x: steerX / steerLength, z: steerZ / steerLength };
  }

  private clearanceAt(x: number, z: number): number {
    let clearance = this.boundary.clearanceAt(x, z, 0.6);

    for (const collider of this.colliders) {
      const colliderClearance = Math.hypot(x - collider.x, z - collider.z) - collider.r - this.collisionRadius;
      clearance = Math.min(clearance, colliderClearance);
    }

    return clearance;
  }

  private pickWanderTarget(): void {
    const angle = Math.random() * Math.PI * 2;
    const radius = 1 + Math.random() * (WANDER_RADIUS - 1);
    this.wanderTarget.set(
      this.homePos.x + Math.cos(angle) * radius,
      0,
      this.homePos.z + Math.sin(angle) * radius,
    );
    const boundedTarget = this.boundary.clampPoint(this.wanderTarget.x, this.wanderTarget.z, 2);
    this.wanderTarget.x = boundedTarget.x;
    this.wanderTarget.z = boundedTarget.z;
  }

  private applyCollision(): void {
    let nx = this.position.x;
    let nz = this.position.z;

    for (let pass = 0; pass < 3; pass++) {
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
    }

    this.position.x = nx;
    this.position.z = nz;
  }

  pushApartFrom(otherPos: THREE.Vector3, otherRadius: number): void {
    const dx = this.position.x - otherPos.x;
    const dz = this.position.z - otherPos.z;
    const dist = Math.hypot(dx, dz);
    const minDist = this.collisionRadius + otherRadius;
    if (dist < minDist) {
      this.position.x = otherPos.x + (dist ? dx / dist : 1) * minDist;
      this.position.z = otherPos.z + (dist ? dz / dist : 0) * minDist;
      this.applyCollision();
      this.position.y = terrainHeight(this.position.x, this.position.z);
      this.dog.group.position.copy(this.position);
    }
  }
}
