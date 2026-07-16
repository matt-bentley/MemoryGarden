import * as THREE from 'three';
import { clamp, damp, terrainHeight } from '../core/utils';
import type { DogSurfaceOverride } from '../dog/DogController';
import type { MiniGame, MiniGameCallbacks, MiniGameStatus } from './MiniGameTypes';
import { MiniGameSpotPicker } from './MiniGameSpotPicker';
import {
  AUTOMATIC_JUMP_ARC_HALF_LENGTH,
  AUTOMATIC_JUMP_CLIP_HALF_WIDTH,
  AUTOMATIC_JUMP_LANE_HALF_WIDTH,
  automaticJumpSurface,
} from './AutomaticJump';

type AgilityState = 'idle' | 'running';
type CourseDisplayMode = 'hidden' | 'preview' | 'active';
type ObstacleKind = 'jump' | 'ramp' | 'seesaw' | 'finish';

interface CourseObstacle {
  kind: ObstacleKind;
  label: string;
  along: number;
  length: number;
  halfWidth: number;
  group: THREE.Group;
  markerMaterial: THREE.MeshBasicMaterial;
  cleared: boolean;
  entered: boolean;
}

interface CourseVisual {
  mesh: THREE.Mesh;
  material: THREE.Material | THREE.Material[];
  castShadow: boolean;
  receiveShadow: boolean;
}

const START_RADIUS = 2.8;
const FINISH_ALONG = 31;
const FINISH_HALF_WIDTH = 1.55;
const COURSE_SAMPLE_STEP = 2.4;
const COURSE_CLEARANCE_MARGIN = 1.3;
const COURSE_LATERAL_SAMPLES = [-2.5, 0, 2.5];
const RAMP_HEIGHT = 1.05;
const RAMP_HALF_WIDTH = 0.61;
const RAMP_BOARD_WIDTH = 1.08;
const RAMP_SEGMENT_RATIO = 1 / 3;
const SEESAW_BASE_HEIGHT = 0.82;
const SEESAW_HALF_WIDTH = 0.56;
const SEESAW_BOARD_WIDTH = 0.98;
const SEESAW_TILT_RANGE = 0.72;
const BOARD_SURFACE_CLEARANCE = 0.11;
const SURFACE_EPSILON = 0.08;

export class AgilityCourseGame implements MiniGame {
  readonly group = new THREE.Group();

  private state: AgilityState = 'idle';
  private timer = 0;
  private currentObstacleIndex = 0;
  private lastAlong = 0;
  private origin = new THREE.Vector3();
  private heading = 0;
  private forwardX = 0;
  private forwardZ = 1;
  private rightX = 1;
  private rightZ = 0;
  private obstacles: CourseObstacle[] = [];
  private startRingMaterial = new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.55 });
  private previewMaterial = new THREE.MeshBasicMaterial({ color: '#9eeaff', transparent: true, opacity: 0.24, depthWrite: false });
  private courseVisuals: CourseVisual[] = [];
  private courseDisplayMode: CourseDisplayMode | null = null;
  private seesawDeck: THREE.Group | null = null;
  private seesawTilt = 0;

  private spotPicker: MiniGameSpotPicker;
  private callbacks: MiniGameCallbacks;

  constructor(spotPicker: MiniGameSpotPicker, callbacks: MiniGameCallbacks) {
    this.spotPicker = spotPicker;
    this.callbacks = callbacks;
    this.group.name = 'AgilityCourse';

    this.placeCourse();
    this.buildCourse();
    this.resetCourse();
  }

  get isActive(): boolean {
    return this.state !== 'idle';
  }

  get playerFrozen(): boolean {
    return false;
  }

  get status(): MiniGameStatus | null {
    if (!this.isActive) return null;
    const obstacle = this.obstacles[this.currentObstacleIndex];
    return {
      label: 'Agility Course',
      objective: obstacle ? `${this.currentObstacleIndex + 1}/${this.obstacles.length}: ${obstacle.label}` : 'Finish!',
      remaining: null,
    };
  }

  canStart(playerPos: THREE.Vector3): boolean {
    return !this.isActive && this.distance2d(playerPos, this.origin) <= START_RADIUS;
  }

  start(playerPos: THREE.Vector3): void {
    this.resetCourse();
    this.state = 'running';
    this.setCourseDisplayMode('active');
    this.timer = 0;
    this.currentObstacleIndex = 0;
    this.lastAlong = this.localFromWorld(playerPos).along;
    this.callbacks.onToast('Agility course! Take each obstacle in order.');
  }

  update(dt: number, time: number, playerPos: THREE.Vector3): void {
    const local = this.localFromWorld(playerPos);
    this.updateVisuals(dt, time, playerPos, local);

    if (!this.isActive) {
      this.lastAlong = local.along;
      return;
    }

    this.timer += dt;
    const obstacle = this.obstacles[this.currentObstacleIndex];
    if (!obstacle) return;

    if (obstacle.kind === 'jump') {
      this.updateJump(obstacle, playerPos, local);
    } else if (obstacle.kind === 'ramp') {
      this.updateLaneObstacle(obstacle, playerPos, local, 'You slipped off the ramp. Try again!', 'You missed the ramp. Try again!');
    } else if (obstacle.kind === 'seesaw') {
      this.updateLaneObstacle(obstacle, playerPos, local, 'You fell off the seesaw. Try again!', 'Line up with the seesaw first.');
    } else {
      this.updateFinish(obstacle, playerPos, local);
    }

    this.lastAlong = local.along;
  }

  cancel(): void {
    this.resetCourse();
  }

  surfaceAt(x: number, z: number, dt = 0): DogSurfaceOverride | null {
    if (!this.isActive) return null;

    const obstacle = this.obstacles[this.currentObstacleIndex];
    if (!obstacle) return null;

    const local = this.localFromXZ(x, z);
    const absLateral = Math.abs(local.lateral);
    if (absLateral > obstacle.halfWidth + 0.18) return null;

    if (obstacle.kind === 'jump') {
      const start = obstacle.along - AUTOMATIC_JUMP_ARC_HALF_LENGTH;
      const end = obstacle.along + AUTOMATIC_JUMP_ARC_HALF_LENGTH;
      if (local.along < start - SURFACE_EPSILON || local.along > end + SURFACE_EPSILON) return null;
      return automaticJumpSurface(local.along - obstacle.along, terrainHeight(x, z));
    }

    if (obstacle.kind === 'ramp') {
      const start = obstacle.along - obstacle.length * 0.5;
      const end = obstacle.along + obstacle.length * 0.5;
      if (local.along < start - SURFACE_EPSILON || local.along > end + SURFACE_EPSILON) return null;

      const progress = clamp((local.along - start) / obstacle.length, 0, 1);
      const profile = this.rampProfile(progress);
      return { y: terrainHeight(x, z) + profile.height + BOARD_SURFACE_CLEARANCE * Math.cos(profile.pitch), pitch: profile.pitch };
    }

    if (obstacle.kind === 'seesaw') {
      const start = obstacle.along - obstacle.length * 0.5;
      const end = obstacle.along + obstacle.length * 0.5;
      if (local.along < start - SURFACE_EPSILON || local.along > end + SURFACE_EPSILON) return null;

      const localAlongFromPivot = local.along - obstacle.along;
      const targetTilt = this.seesawTargetTilt(obstacle, local.along);
      const surfaceTilt = dt > 0 ? damp(this.seesawTilt, targetTilt, 5.5, dt) : this.seesawTilt;
      const height = Math.max(0.08, SEESAW_BASE_HEIGHT - localAlongFromPivot * Math.sin(surfaceTilt)) + BOARD_SURFACE_CLEARANCE * Math.cos(surfaceTilt);
      return { y: terrainHeight(x, z) + height, pitch: surfaceTilt };
    }

    return null;
  }

  private updateJump(obstacle: CourseObstacle, playerPos: THREE.Vector3, local: { along: number; lateral: number }): void {
    const start = obstacle.along - AUTOMATIC_JUMP_ARC_HALF_LENGTH;
    const end = obstacle.along + AUTOMATIC_JUMP_ARC_HALF_LENGTH;
    const nearJumpPlane = Math.abs(local.along - obstacle.along) <= 0.45;
    const absLateral = Math.abs(local.lateral);
    const insideLane = absLateral <= obstacle.halfWidth;

    if (nearJumpPlane && absLateral > obstacle.halfWidth && absLateral <= AUTOMATIC_JUMP_CLIP_HALF_WIDTH) {
      this.fail('You clipped the jump. Try again!', playerPos);
      return;
    }

    if (!obstacle.entered) {
      if (local.along < start) return;
      if (!insideLane) {
        this.fail(absLateral <= AUTOMATIC_JUMP_CLIP_HALF_WIDTH ? 'You clipped the jump. Try again!' : 'You missed the jump. Try again!', playerPos);
        return;
      }

      obstacle.entered = true;
      if (local.along < end) return;
    }

    if (!insideLane) {
      this.fail(absLateral <= AUTOMATIC_JUMP_CLIP_HALF_WIDTH ? 'You clipped the jump. Try again!' : 'You missed the jump. Try again!', playerPos);
      return;
    }

    if (local.along >= end) this.clearCurrent(playerPos);
  }

  private updateLaneObstacle(
    obstacle: CourseObstacle,
    playerPos: THREE.Vector3,
    local: { along: number; lateral: number },
    fallMessage: string,
    missMessage: string,
  ): void {
    const start = obstacle.along - obstacle.length * 0.5;
    const end = obstacle.along + obstacle.length * 0.5;
    const absLateral = Math.abs(local.lateral);
    const insideLane = absLateral <= obstacle.halfWidth;

    if (!obstacle.entered) {
      if (local.along < start - SURFACE_EPSILON) return;
      if (insideLane) {
        obstacle.entered = true;
        if (local.along >= end) this.clearCurrent(playerPos);
        return;
      }
      this.fail(missMessage, playerPos);
      return;
    }

    if (local.along < end && !insideLane) {
      this.fail(fallMessage, playerPos);
      return;
    }

    if (local.along >= end) {
      if (insideLane) {
        this.clearCurrent(playerPos);
      } else {
        this.fail(fallMessage, playerPos);
      }
    }
  }

  private updateFinish(obstacle: CourseObstacle, playerPos: THREE.Vector3, local: { along: number; lateral: number }): void {
    const crossedFinish = this.lastAlong < obstacle.along && local.along >= obstacle.along;
    if (!crossedFinish) return;

    if (Math.abs(local.lateral) <= FINISH_HALF_WIDTH) {
      obstacle.cleared = true;
      this.callbacks.onWin('Agility course complete! +1 treat!', this.worldAt(obstacle.along, 0, 0.6));
      this.resetCourse();
    } else {
      this.fail('You missed the finish gate. Try again!', playerPos);
    }
  }

  private clearCurrent(playerPos: THREE.Vector3): void {
    const obstacle = this.obstacles[this.currentObstacleIndex];
    if (!obstacle) return;

    obstacle.cleared = true;
    obstacle.entered = false;
    obstacle.markerMaterial.color.set('#7e9160');
    this.callbacks.onChime(0.72);
    this.callbacks.onParticles(this.worldAt(obstacle.along, 0, 0.45), {
      color: '#ffe9a8', count: 20, speed: 1.8, gravity: 2.4, size: 0.08, life: 0.85,
    });

    this.currentObstacleIndex++;
    const nextObstacle = this.obstacles[this.currentObstacleIndex];
    if (nextObstacle) {
      this.callbacks.onToast(`${obstacle.label} clear. Next: ${nextObstacle.label}.`, 1400);
    } else {
      this.callbacks.onWin('Agility course complete! +1 treat!', playerPos.clone().setY(terrainHeight(playerPos.x, playerPos.z) + 0.6));
      this.resetCourse();
    }
  }

  private fail(message: string, playerPos: THREE.Vector3): void {
    this.callbacks.onParticles(playerPos.clone().setY(terrainHeight(playerPos.x, playerPos.z) + 0.35), {
      color: '#b65b3a', count: 22, speed: 1.7, gravity: 3.4, size: 0.09, life: 0.8,
    });
    this.callbacks.onLose(message);
    this.resetCourse();
  }

  private resetCourse(): void {
    this.state = 'idle';
    this.timer = 0;
    this.currentObstacleIndex = 0;
    this.lastAlong = 0;
    this.seesawTilt = 0;
    if (this.seesawDeck) this.seesawDeck.rotation.x = 0;
    for (const obstacle of this.obstacles) {
      obstacle.cleared = false;
      obstacle.entered = false;
      obstacle.markerMaterial.color.set('#ffe9a8');
      obstacle.markerMaterial.opacity = obstacle.kind === 'finish' ? 0.38 : 0.22;
    }
    this.setCourseDisplayMode('hidden');
  }

  private updateVisuals(dt: number, time: number, playerPos: THREE.Vector3, local: { along: number; lateral: number }): void {
    const nearStart = this.canStart(playerPos);
    const displayMode: CourseDisplayMode = this.isActive ? 'active' : nearStart ? 'preview' : 'hidden';
    this.setCourseDisplayMode(displayMode);

    const gatePulse = 0.5 + Math.sin(time * 4) * 0.5;
    this.startRingMaterial.opacity = this.isActive ? 0.22 : nearStart ? 0.72 + gatePulse * 0.18 : 0.42 + gatePulse * 0.1;
    if (displayMode === 'preview') this.previewMaterial.opacity = 0.2 + gatePulse * 0.12;

    for (let obstacleIndex = 0; obstacleIndex < this.obstacles.length; obstacleIndex++) {
      const obstacle = this.obstacles[obstacleIndex];
      const isCurrent = this.isActive && obstacleIndex === this.currentObstacleIndex;
      const pulse = 0.5 + Math.sin(time * 5 + obstacle.along) * 0.5;
      if (isCurrent) {
        obstacle.markerMaterial.opacity = 0.58 + pulse * 0.18;
      } else if (obstacle.cleared) {
        obstacle.markerMaterial.opacity = 0.42;
      } else {
        obstacle.markerMaterial.opacity = obstacle.kind === 'finish' ? 0.34 : 0.18;
      }
    }

    this.updateSeesaw(dt, local);
  }

  private updateSeesaw(dt: number, local: { along: number; lateral: number }): void {
    const seesawObstacle = this.obstacles.find(obstacle => obstacle.kind === 'seesaw');
    let targetTilt = 0;

    if (seesawObstacle && this.isActive && this.obstacles[this.currentObstacleIndex] === seesawObstacle) {
      targetTilt = this.seesawTargetTilt(seesawObstacle, local.along);
    }

    this.seesawTilt = damp(this.seesawTilt, targetTilt, 5.5, dt);
    if (this.seesawDeck) this.seesawDeck.rotation.x = this.seesawTilt;
  }

  private seesawTargetTilt(obstacle: CourseObstacle, along: number): number {
    const start = obstacle.along - obstacle.length * 0.5;
    const progress = clamp((along - start) / obstacle.length, 0, 1);
    if (along < start - 0.7 || along > obstacle.along + obstacle.length * 0.65) return 0;
    return (progress - 0.5) * SEESAW_TILT_RANGE;
  }

  private placeCourse(): void {
    for (let attemptIndex = 0; attemptIndex < 160; attemptIndex++) {
      const candidate = this.spotPicker.pick({ margin: 4 });
      const heading = Math.random() * Math.PI * 2;
      if (this.courseFits(candidate, heading)) {
        this.setCourseFrame(candidate, heading);
        return;
      }
    }

    this.setCourseFrame(new THREE.Vector3(-24, terrainHeight(-24, 12), 12), Math.PI / 2);
  }

  private courseFits(origin: THREE.Vector3, heading: number): boolean {
    const forwardX = Math.sin(heading);
    const forwardZ = Math.cos(heading);
    const rightX = Math.cos(heading);
    const rightZ = -Math.sin(heading);

    for (let sampleAlong = -2; sampleAlong <= FINISH_ALONG + 3; sampleAlong += COURSE_SAMPLE_STEP) {
      for (const sampleLateral of COURSE_LATERAL_SAMPLES) {
        const sampleX = origin.x + forwardX * sampleAlong + rightX * sampleLateral;
        const sampleZ = origin.z + forwardZ * sampleAlong + rightZ * sampleLateral;
        if (this.spotPicker.clearanceAt(sampleX, sampleZ, COURSE_CLEARANCE_MARGIN) <= 0) return false;
      }
    }

    return true;
  }

  private setCourseFrame(origin: THREE.Vector3, heading: number): void {
    this.origin.set(origin.x, terrainHeight(origin.x, origin.z), origin.z);
    this.heading = heading;
    this.forwardX = Math.sin(heading);
    this.forwardZ = Math.cos(heading);
    this.rightX = Math.cos(heading);
    this.rightZ = -Math.sin(heading);
  }

  private buildCourse(): void {
    const startGate = this.buildStartGate();
    this.placeObject(startGate, 0);
    this.group.add(startGate);

    this.obstacles = [
      this.buildJump('First Jump', 5.2),
      this.buildRamp(11.8),
      this.buildJump('Second Jump', 17.8),
      this.buildSeesaw(24.3),
      this.buildFinish(FINISH_ALONG),
    ];

    for (const obstacle of this.obstacles) {
      this.placeObject(obstacle.group, obstacle.along);
      this.captureCourseVisuals(obstacle.group);
      this.group.add(obstacle.group);
    }
  }

  private captureCourseVisuals(object: THREE.Object3D): void {
    object.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      this.courseVisuals.push({
        mesh: child,
        material: child.material,
        castShadow: child.castShadow,
        receiveShadow: child.receiveShadow,
      });
    });
  }

  private setCourseDisplayMode(mode: CourseDisplayMode): void {
    if (this.courseDisplayMode === mode) return;
    this.courseDisplayMode = mode;

    const visible = mode !== 'hidden';
    const preview = mode === 'preview';
    for (const obstacle of this.obstacles) {
      obstacle.group.visible = visible;
    }
    for (const visual of this.courseVisuals) {
      visual.mesh.material = preview ? this.previewMaterial : visual.material;
      visual.mesh.castShadow = preview ? false : visual.castShadow;
      visual.mesh.receiveShadow = preview ? false : visual.receiveShadow;
    }
  }

  private buildStartGate(): THREE.Group {
    const gate = new THREE.Group();
    const postMat = new THREE.MeshStandardMaterial({ color: '#fff4ce', roughness: 0.8 });
    const tapeMat = new THREE.MeshStandardMaterial({ color: '#e0913a', roughness: 0.7 });

    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.8, 0.035, 8, 64), this.startRingMaterial);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.07;
    gate.add(ring);

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.55, 10), postMat);
      post.position.set(side * 1.15, 0.78, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      gate.add(post);

      const flag = this.makeBox(0.44, 0.22, 0.05, side > 0 ? '#7e9160' : '#b65b3a');
      flag.position.set(side * 1.15, 1.35, -0.22);
      gate.add(flag);
    }

    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 2.55, 10), tapeMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.y = 1.55;
    topBar.castShadow = true;
    gate.add(topBar);
    return gate;
  }

  private buildJump(label: string, along: number): CourseObstacle {
    const jump = new THREE.Group();
    const markerMaterial = this.addGroundMarker(jump, 1.35, '#ffe9a8');
    const postMat = new THREE.MeshStandardMaterial({ color: '#fff4ce', roughness: 0.75 });
    const barMat = new THREE.MeshStandardMaterial({ color: '#b65b3a', roughness: 0.68 });

    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.92, 10), postMat);
      post.position.set(side * 1.16, 0.46, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      jump.add(post);

      const foot = this.makeBox(0.5, 0.08, 0.42, '#8a6a48');
      foot.position.set(side * 1.16, 0.06, 0);
      jump.add(foot);
    }

    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 2.22, 10), barMat);
    bar.rotation.z = Math.PI / 2;
    bar.position.y = 0.72;
    bar.castShadow = true;
    jump.add(bar);

    return { kind: 'jump', label, along, length: 0.9, halfWidth: AUTOMATIC_JUMP_LANE_HALF_WIDTH, group: jump, markerMaterial, cleared: false, entered: false };
  }

  private buildRamp(along: number): CourseObstacle {
    const ramp = new THREE.Group();
    const markerMaterial = this.addGroundMarker(ramp, 0.92, '#ffe9a8');
    const length = 6;
    const segment = length * RAMP_SEGMENT_RATIO;
    const slopeLength = Math.hypot(segment, RAMP_HEIGHT);
    const slopeAngle = Math.atan2(RAMP_HEIGHT, segment);
    const baseY = 0.08;
    const topY = baseY + RAMP_HEIGHT;

    const upDeck = this.makeRampSegment(RAMP_BOARD_WIDTH, slopeLength, '#c7894b');
    upDeck.position.set(0, baseY + RAMP_HEIGHT * 0.5, -length * 0.5 + segment * 0.5);
    upDeck.rotation.x = -slopeAngle;
    ramp.add(upDeck);

    const flatDeck = this.makeRampSegment(RAMP_BOARD_WIDTH, segment, '#d4a05f');
    flatDeck.position.set(0, topY, 0);
    ramp.add(flatDeck);

    const downDeck = this.makeRampSegment(RAMP_BOARD_WIDTH, slopeLength, '#c7894b');
    downDeck.position.set(0, baseY + RAMP_HEIGHT * 0.5, length * 0.5 - segment * 0.5);
    downDeck.rotation.x = slopeAngle;
    ramp.add(downDeck);

    const lowSupport = this.makeBox(RAMP_BOARD_WIDTH + 0.18, 0.2, 0.16, '#8a6a48');
    lowSupport.position.set(0, 0.12, -length * 0.45);
    ramp.add(lowSupport);
    const midSupport = this.makeBox(RAMP_BOARD_WIDTH + 0.18, 0.8, 0.18, '#8a6a48');
    midSupport.position.set(0, 0.4, 0);
    ramp.add(midSupport);
    const farSupport = this.makeBox(RAMP_BOARD_WIDTH + 0.18, 0.2, 0.16, '#8a6a48');
    farSupport.position.set(0, 0.12, length * 0.45);
    ramp.add(farSupport);

    return { kind: 'ramp', label: 'Ramp', along, length, halfWidth: RAMP_HALF_WIDTH, group: ramp, markerMaterial, cleared: false, entered: false };
  }

  private buildSeesaw(along: number): CourseObstacle {
    const seesaw = new THREE.Group();
    const markerMaterial = this.addGroundMarker(seesaw, 0.92, '#ffe9a8');
    const length = 6.2;
    const deck = new THREE.Group();
    deck.position.y = SEESAW_BASE_HEIGHT;
    this.seesawDeck = deck;

    const board = this.makeBox(SEESAW_BOARD_WIDTH, 0.16, length, '#d4a05f');
    deck.add(board);
    for (const side of [-1, 1]) {
      const rail = this.makeBox(0.08, 0.16, length * 0.92, '#fff4ce');
      rail.position.set(side * (SEESAW_BOARD_WIDTH * 0.5 + 0.08), 0.13, 0);
      deck.add(rail);
    }
    seesaw.add(deck);

    const pivot = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.18, 2.1, 12),
      new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 0.82 }),
    );
    pivot.rotation.z = Math.PI / 2;
    pivot.position.y = SEESAW_BASE_HEIGHT - 0.22;
    pivot.castShadow = true;
    pivot.receiveShadow = true;
    seesaw.add(pivot);

    return { kind: 'seesaw', label: 'Seesaw', along, length, halfWidth: SEESAW_HALF_WIDTH, group: seesaw, markerMaterial, cleared: false, entered: false };
  }

  private buildFinish(along: number): CourseObstacle {
    const finish = new THREE.Group();
    const markerMaterial = this.addGroundMarker(finish, 1.55, '#7e9160');
    const ringMat = new THREE.MeshStandardMaterial({ color: '#fff4ce', roughness: 0.72 });

    const hoop = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 10, 64), ringMat);
    hoop.position.y = 1.12;
    hoop.castShadow = true;
    finish.add(hoop);

    for (const side of [-1, 1]) {
      const ribbon = this.makeBox(0.22, 0.58, 0.05, side > 0 ? '#7e9160' : '#e0913a');
      ribbon.position.set(side * 1.34, 0.86, 0);
      ribbon.rotation.z = side * 0.12;
      finish.add(ribbon);
    }

    return { kind: 'finish', label: 'Finish Gate', along, length: 1, halfWidth: FINISH_HALF_WIDTH, group: finish, markerMaterial, cleared: false, entered: false };
  }

  private addGroundMarker(group: THREE.Group, radius: number, color: string): THREE.MeshBasicMaterial {
    const markerMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.2, depthWrite: false });
    const marker = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.03, 8, 56), markerMaterial);
    marker.rotation.x = Math.PI / 2;
    marker.position.y = 0.07;
    group.add(marker);
    return markerMaterial;
  }

  private makeBox(width: number, height: number, depth: number, color: string): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(width, height, depth),
      new THREE.MeshStandardMaterial({ color, roughness: 0.82 }),
    );
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  private makeRampSegment(width: number, length: number, color: string): THREE.Group {
    const segment = new THREE.Group();
    const board = this.makeBox(width, 0.16, length, color);
    board.receiveShadow = true;
    segment.add(board);

    for (const side of [-1, 1]) {
      const rail = this.makeBox(0.07, 0.18, length * 0.96, '#fff4ce');
      rail.position.set(side * (width * 0.5 + 0.08), 0.15, 0);
      segment.add(rail);
    }

    return segment;
  }

  private rampProfile(progress: number): { height: number; pitch: number } {
    const baseY = 0.08;
    const upEnd = RAMP_SEGMENT_RATIO;
    const flatEnd = 1 - RAMP_SEGMENT_RATIO;
    const slopePitch = Math.atan2(RAMP_HEIGHT, 6 * RAMP_SEGMENT_RATIO);

    if (progress < upEnd) {
      return { height: baseY + (progress / upEnd) * RAMP_HEIGHT, pitch: slopePitch };
    }
    if (progress <= flatEnd) {
      return { height: baseY + RAMP_HEIGHT, pitch: 0 };
    }

    const downProgress = (progress - flatEnd) / RAMP_SEGMENT_RATIO;
    return { height: baseY + (1 - downProgress) * RAMP_HEIGHT, pitch: -slopePitch };
  }

  private placeObject(object: THREE.Object3D, along: number, lateral = 0): void {
    object.position.copy(this.worldAt(along, lateral));
    object.rotation.y = this.heading;
  }

  private worldAt(along: number, lateral = 0, heightOffset = 0): THREE.Vector3 {
    const worldX = this.origin.x + this.forwardX * along + this.rightX * lateral;
    const worldZ = this.origin.z + this.forwardZ * along + this.rightZ * lateral;
    return new THREE.Vector3(worldX, terrainHeight(worldX, worldZ) + heightOffset, worldZ);
  }

  private localFromWorld(world: THREE.Vector3): { along: number; lateral: number } {
    return this.localFromXZ(world.x, world.z);
  }

  private localFromXZ(x: number, z: number): { along: number; lateral: number } {
    const deltaX = x - this.origin.x;
    const deltaZ = z - this.origin.z;
    return {
      along: deltaX * this.forwardX + deltaZ * this.forwardZ,
      lateral: deltaX * this.rightX + deltaZ * this.rightZ,
    };
  }

  private distance2d(first: THREE.Vector3, second: THREE.Vector3): number {
    return Math.hypot(first.x - second.x, first.z - second.z);
  }
}