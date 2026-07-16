import * as THREE from 'three';
import { terrainHeight } from '../core/utils';
import type { DogSurfaceOverride } from '../dog/DogController';
import type { CompanionDog } from '../dog/CompanionDog';
import type { MiniGame, MiniGameStatus } from './MiniGameTypes';
import { WoodlandRoute } from './WoodlandRoute';
import {
  AUTOMATIC_JUMP_ARC_HALF_LENGTH,
  AUTOMATIC_JUMP_CLIP_HALF_WIDTH,
  AUTOMATIC_JUMP_LANE_HALF_WIDTH,
  automaticJumpSurface,
} from './AutomaticJump';

export type WoodlandRaceMode = 'solo' | 'race';
type WoodlandRaceState = 'idle' | 'countdown' | 'running';

export interface WoodlandRaceResult {
  mode: WoodlandRaceMode;
  outcome: 'completed' | 'won' | 'lost';
  elapsed: number;
  position: THREE.Vector3;
}

export interface WoodlandRaceCallbacks {
  onPlayerReset: (position: THREE.Vector3, heading: number) => void;
  onRaceBoundaryChange: (active: boolean) => void;
  onCountdown: (value: number | 'GO' | null) => void;
  onResult: (result: WoodlandRaceResult) => void;
  onToast: (message: string, ms?: number) => void;
  onChime: (intensity: number) => void;
  onParticles: (position: THREE.Vector3, opts: { color: string; count: number; speed: number; gravity?: number; size?: number; life?: number }) => void;
}

const START_RADIUS = 3.1;
const COUNTDOWN_DURATION = 3;
const COMPANION_SPEED = 7.2;
const PLAYER_LATERAL = 0.55;
const COMPANION_LATERAL = -0.55;
const FINISH_HALF_WIDTH = 1.7;

/** Timed solo and companion races around the permanent woodland route. */
export class WoodlandRaceGame implements MiniGame {
  readonly group = new THREE.Group();

  private state: WoodlandRaceState = 'idle';
  private mode: WoodlandRaceMode = 'solo';
  private elapsed = 0;
  private countdownRemaining = 0;
  private goDisplayRemaining = 0;
  private lastCountdownValue: number | 'GO' | null = null;
  private currentJumpIndex = 0;
  private jumpEntered = false;
  private checkpointS = 0;
  private lastPlayerS = 0;
  private companionS = 0;
  private companionFinished = false;
  private companionFinishedFirst = false;

  private route: WoodlandRoute;
  private companion: CompanionDog;
  private callbacks: WoodlandRaceCallbacks;

  constructor(route: WoodlandRoute, companion: CompanionDog, callbacks: WoodlandRaceCallbacks) {
    this.route = route;
    this.companion = companion;
    this.callbacks = callbacks;
    this.group.name = 'WoodlandRaceGame';
  }

  setCompanion(companion: CompanionDog): void {
    this.companion.endRaceControl();
    this.companion = companion;
  }

  get isActive(): boolean {
    return this.state !== 'idle';
  }

  get playerFrozen(): boolean {
    return this.state === 'countdown';
  }

  get controlsCompanion(): boolean {
    return this.isActive && this.mode === 'race';
  }

  get status(): MiniGameStatus | null {
    if (!this.isActive) return null;
    if (this.state === 'countdown') {
      return {
        label: this.mode === 'solo' ? 'Woodland Time Trial' : 'Woodland Race',
        objective: 'Ready at the start',
        remaining: null,
      };
    }

    const allJumpsClear = this.currentJumpIndex >= this.route.jumpDistances.length;
    const objective = this.companionFinishedFirst
      ? 'Your friend finished - complete your run'
      : allJumpsClear
        ? 'Race through the finish gate'
        : `Jump ${this.currentJumpIndex + 1}/${this.route.jumpDistances.length}`;
    return {
      label: this.mode === 'solo' ? 'Woodland Time Trial' : 'Woodland Race',
      objective,
      remaining: null,
      elapsed: this.elapsed,
    };
  }

  canStart(playerPosition: THREE.Vector3): boolean {
    return !this.isActive && playerPosition.distanceTo(this.route.worldAt(0)) <= START_RADIUS;
  }

  start(mode: WoodlandRaceMode): void {
    this.cancel();
    this.mode = mode;
    this.state = 'countdown';
    this.elapsed = 0;
    this.countdownRemaining = COUNTDOWN_DURATION;
    this.goDisplayRemaining = 0;
    this.lastCountdownValue = null;
    this.currentJumpIndex = 0;
    this.jumpEntered = false;
    this.checkpointS = 0;
    this.lastPlayerS = 0;
    this.companionS = 0;
    this.companionFinished = false;
    this.companionFinishedFirst = false;
    this.callbacks.onRaceBoundaryChange(true);
    this.callbacks.onPlayerReset(this.route.worldAt(0, PLAYER_LATERAL), this.route.headingAt(0));
    if (mode === 'race') {
      this.companion.beginRaceControl(this.route.worldAt(0, COMPANION_LATERAL), this.route.headingAt(0));
    }
    this.updateCountdownDisplay();
  }

  update(dt: number, _time: number, playerPosition: THREE.Vector3): void {
    if (this.state === 'idle') return;
    if (this.state === 'countdown') {
      this.countdownRemaining = Math.max(0, this.countdownRemaining - dt);
      this.updateCountdownDisplay();
      if (this.countdownRemaining <= 0) {
        this.state = 'running';
        this.lastPlayerS = this.route.project(playerPosition.x, playerPosition.z, 0).s;
        this.lastCountdownValue = 'GO';
        this.goDisplayRemaining = 0.8;
        this.callbacks.onCountdown('GO');
      }
      return;
    }

    if (this.lastCountdownValue === 'GO') {
      this.goDisplayRemaining = Math.max(0, this.goDisplayRemaining - dt);
      if (this.goDisplayRemaining <= 0) {
        this.lastCountdownValue = null;
        this.callbacks.onCountdown(null);
      }
    }

    this.elapsed += dt;
    const playerProjection = this.route.project(playerPosition.x, playerPosition.z, this.lastPlayerS);
    if (this.updatePlayerJump(playerProjection.s, playerProjection.lateral, playerPosition)) return;

    const previousCompanionS = this.companionS;
    if (this.mode === 'race' && !this.companionFinished) this.updateCompanion(dt);

    const playerFinished =
      this.currentJumpIndex >= this.route.jumpDistances.length &&
      this.lastPlayerS < this.route.totalLength &&
      playerProjection.s >= this.route.totalLength - 0.001 &&
      Math.abs(playerProjection.lateral) <= FINISH_HALF_WIDTH;
    const companionCrossed =
      this.mode === 'race' &&
      !this.companionFinished &&
      previousCompanionS < this.route.totalLength &&
      this.companionS >= this.route.totalLength;

    if (playerFinished) {
      let outcome: WoodlandRaceResult['outcome'] = this.mode === 'solo' ? 'completed' : 'won';
      if (this.mode === 'race') {
        const playerFraction = this.crossingFraction(this.lastPlayerS, playerProjection.s, this.route.totalLength);
        const companionFraction = companionCrossed
          ? this.crossingFraction(previousCompanionS, this.companionS, this.route.totalLength)
          : Infinity;
        if (this.companionFinishedFirst || companionFraction < playerFraction) outcome = 'lost';
      }
      this.finish(outcome, playerPosition);
      return;
    }

    if (companionCrossed) {
      this.companionFinished = true;
      this.companionFinishedFirst = true;
      this.callbacks.onToast('Your friend finished! Complete your run.', 2800);
    }

    this.lastPlayerS = playerProjection.s;
  }

  cancel(): void {
    if (this.state !== 'idle') {
      this.callbacks.onRaceBoundaryChange(false);
      this.callbacks.onCountdown(null);
    }
    this.companion.endRaceControl();
    this.state = 'idle';
    this.goDisplayRemaining = 0;
    this.lastCountdownValue = null;
  }

  surfaceAt(x: number, z: number): DogSurfaceOverride | null {
    if (this.state !== 'running') return null;
    const jumpDistance = this.route.jumpDistances[this.currentJumpIndex];
    if (jumpDistance === undefined) return null;
    const projection = this.route.project(x, z, this.lastPlayerS);
    if (Math.abs(projection.lateral) > AUTOMATIC_JUMP_LANE_HALF_WIDTH + 0.18) return null;
    return automaticJumpSurface(projection.s - jumpDistance, terrainHeight(x, z));
  }

  private updatePlayerJump(s: number, lateral: number, playerPosition: THREE.Vector3): boolean {
    const jumpDistance = this.route.jumpDistances[this.currentJumpIndex];
    if (jumpDistance === undefined) return false;

    const start = jumpDistance - AUTOMATIC_JUMP_ARC_HALF_LENGTH;
    const end = jumpDistance + AUTOMATIC_JUMP_ARC_HALF_LENGTH;
    const insideLane = Math.abs(lateral) <= AUTOMATIC_JUMP_LANE_HALF_WIDTH;
    const nearJump = Math.abs(s - jumpDistance) <= 0.45;
    if (nearJump && !insideLane && Math.abs(lateral) <= AUTOMATIC_JUMP_CLIP_HALF_WIDTH) {
      this.resetToCheckpoint('You clipped the jump. Back to your checkpoint!', playerPosition);
      return true;
    }

    if (!this.jumpEntered) {
      if (s < start) return false;
      if (!insideLane) {
        const message = Math.abs(lateral) <= AUTOMATIC_JUMP_CLIP_HALF_WIDTH
          ? 'You clipped the jump. Back to your checkpoint!'
          : 'You missed the jump. Back to your checkpoint!';
        this.resetToCheckpoint(message, playerPosition);
        return true;
      }
      this.jumpEntered = true;
    }

    if (s < end && !insideLane) {
      this.resetToCheckpoint('You slipped out of the jump lane!', playerPosition);
      return true;
    }
    if (s < start - 0.2) {
      this.resetToCheckpoint('Keep moving forward through the jump!', playerPosition);
      return true;
    }
    if (s < end) return false;
    if (!insideLane) {
      this.resetToCheckpoint('You missed the landing. Back to your checkpoint!', playerPosition);
      return true;
    }

    this.currentJumpIndex++;
    this.jumpEntered = false;
    this.checkpointS = Math.min(jumpDistance + AUTOMATIC_JUMP_ARC_HALF_LENGTH + 1.3, this.route.totalLength);
    this.callbacks.onChime(0.72);
    this.callbacks.onParticles(this.route.worldAt(jumpDistance, 0, 0.5), {
      color: '#ffe9a8', count: 20, speed: 1.8, gravity: 2.4, size: 0.08, life: 0.85,
    });
    const nextNumber = this.currentJumpIndex + 1;
    this.callbacks.onToast(
      this.currentJumpIndex < this.route.jumpDistances.length
        ? `Jump clear! Next: jump ${nextNumber}.`
        : 'All jumps clear! Race to the finish.',
      1400,
    );
    return false;
  }

  private resetToCheckpoint(message: string, playerPosition: THREE.Vector3): void {
    this.callbacks.onParticles(playerPosition.clone().setY(terrainHeight(playerPosition.x, playerPosition.z) + 0.35), {
      color: '#b65b3a', count: 22, speed: 1.7, gravity: 3.4, size: 0.09, life: 0.8,
    });
    this.callbacks.onToast(message, 1800);
    this.jumpEntered = false;
    this.lastPlayerS = this.checkpointS;
    this.callbacks.onPlayerReset(
      this.route.worldAt(this.checkpointS, PLAYER_LATERAL),
      this.route.headingAt(this.checkpointS),
    );
  }

  private updateCompanion(dt: number): void {
    this.companionS = Math.min(this.route.totalLength, this.companionS + COMPANION_SPEED * dt);
    const basePosition = this.route.worldAt(this.companionS, COMPANION_LATERAL);
    let surface: DogSurfaceOverride | null = null;
    for (const jumpDistance of this.route.jumpDistances) {
      surface = automaticJumpSurface(this.companionS - jumpDistance, basePosition.y);
      if (surface) break;
    }
    if (surface) basePosition.y = surface.y;
    this.companion.updateRaceControl(
      dt,
      basePosition,
      this.route.headingAt(this.companionS),
      surface?.pitch ?? 0,
      surface?.jumpProgress ?? 0,
      COMPANION_SPEED / 8.5,
    );
  }

  private updateCountdownDisplay(): void {
    const value = Math.max(1, Math.ceil(this.countdownRemaining));
    if (value === this.lastCountdownValue) return;
    this.lastCountdownValue = value;
    this.callbacks.onCountdown(value);
  }

  private crossingFraction(previous: number, current: number, target: number): number {
    if (current <= previous) return Infinity;
    return Math.max(0, Math.min(1, (target - previous) / (current - previous)));
  }

  private finish(outcome: WoodlandRaceResult['outcome'], playerPosition: THREE.Vector3): void {
    const result: WoodlandRaceResult = {
      mode: this.mode,
      outcome,
      elapsed: this.elapsed,
      position: playerPosition.clone(),
    };
    this.callbacks.onRaceBoundaryChange(false);
    this.callbacks.onCountdown(null);
    this.companion.endRaceControl();
    this.state = 'idle';
    this.callbacks.onResult(result);
  }
}