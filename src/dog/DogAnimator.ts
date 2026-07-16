import { Dog } from './Dog';
import { damp, clamp } from '../core/utils';

export type DogAction = 'idle' | 'walk' | 'sniff' | 'dig' | 'bark' | 'roll';

/**
 * Procedural animation: leg gait, ear/tail physics, sniffing, digging,
 * barking and rolling — all keyframe-free.
 */
export class DogAnimator {
  private dog: Dog;
  private t = 0;
  private gaitPhase = 0;
  private wagPhase = 0;
  private speedFactor = 0; // 0 idle .. 1 running
  action: DogAction = 'idle';
  private actionTime = 0;
  private actionDuration = 0;
  wagBoost = 0; // extra tail wag (petting/tricks)
  /** Lateral roll speed (units/s) — controllers apply this perpendicular to heading. */
  rollLateral = 0;
  /** 0 when grounded, 0..1 while an agility jump surface is active. */
  jumpProgress = 0;
  private baseBodyY: number;

  onActionEnd: ((action: DogAction) => void) | null = null;

  constructor(dog: Dog) {
    this.dog = dog;
    this.baseBodyY = dog.body.position.y;
  }

  /** Trigger a timed action. Returns false if busy. */
  play(action: DogAction, duration: number): boolean {
    if (this.action === 'sniff' || this.action === 'dig' || this.action === 'roll') return false;
    this.action = action;
    this.actionTime = 0;
    this.actionDuration = duration;
    return true;
  }

  get busy(): boolean {
    return this.action === 'sniff' || this.action === 'dig' || this.action === 'roll' || this.action === 'bark';
  }

  resetAction(): void {
    this.action = 'idle';
    this.actionTime = 0;
    this.actionDuration = 0;
    this.rollLateral = 0;
    this.jumpProgress = 0;
  }

  update(dt: number, speed01: number): void {
    this.t += dt;
    this.speedFactor = damp(this.speedFactor, speed01, 8, dt);
    if (this.wagBoost > 0) this.wagBoost = Math.max(0, this.wagBoost - dt);

    if (this.busy) {
      this.actionTime += dt;
      if (this.actionTime >= this.actionDuration) {
        const finished = this.action;
        this.action = 'idle';
        this.onActionEnd?.(finished);
      }
    } else {
      this.action = this.speedFactor > 0.08 ? 'walk' : 'idle';
    }

    const d = this.dog;
    const s = this.speedFactor;

    // ---------- Gait ----------
    // Blend from trot to bound when running
    const runBlend = clamp((s - 0.65) / 0.25, 0, 1);
    const gaitSpeed = 7 + s * 6 + runBlend * 2;
    const stride = 0.55 * Math.min(1, s * 1.6) * (1 + runBlend * 0.45);
    this.gaitPhase += gaitSpeed * dt;
    const phase = this.gaitPhase;
    // Trot: diagonal pairs (FL+BR, FR+BL)
    // Bound: front pair together, back pair together
    const trotOffsets = [0, Math.PI, Math.PI, 0];
    const boundOffsets = [0, 0.28, Math.PI, Math.PI + 0.28];
    d.legs.forEach((leg, i) => {
      const offset = trotOffsets[i] + (boundOffsets[i] - trotOffsets[i]) * runBlend;
      const p = phase + offset;
      leg.rotation.z = Math.sin(p) * stride;
      const lift = 0.06 + runBlend * 0.08;
      leg.position.y = -0.28 + Math.max(0, Math.sin(p + Math.PI / 2)) * lift * s;
    });

    // ---------- Body bob & lean ----------
    const walkBob = Math.sin(phase * 2) * 0.025;
    const boundBob = Math.abs(Math.sin(phase)) * 0.09;
    let bodyY = this.baseBodyY + (walkBob + (boundBob - walkBob) * runBlend) * s + Math.sin(this.t * 1.8) * 0.008;
    let bodyPitch = -s * 0.05 - runBlend * Math.sin(phase) * 0.08 * s;
    let bodyRoll = 0;

    // ---------- Head ----------
    let headPitch = Math.sin(this.t * 1.1) * 0.04 + runBlend * Math.sin(phase) * 0.06 * s;
    let headYaw = Math.sin(this.t * 0.7) * 0.08 * (1 - s);
    let headY = 0.38;

    // ---------- Action overrides ----------
    const at = this.actionTime;
    const progress = this.actionDuration > 0 ? at / this.actionDuration : 0;

    if (this.action === 'sniff') {
      // Head down, nose wiggling along the ground
      const down = Math.sin(Math.min(progress * Math.PI, Math.PI));
      headPitch = 0.85 * down;
      headY = 0.38 - 0.16 * down;
      headYaw = Math.sin(at * 12) * 0.12 * down;
      bodyPitch = 0.12 * down;
    } else if (this.action === 'dig') {
      const down = Math.sin(Math.min(progress * Math.PI, Math.PI));
      bodyPitch = 0.3 * down;
      headPitch = 0.5 * down;
      headY = 0.38 - 0.1 * down;
      // Front paws alternate digging fast
      const digPhase = at * 16;
      d.legs[0].rotation.z = (Math.sin(digPhase) * 0.9 - 0.4) * down;
      d.legs[1].rotation.z = (Math.sin(digPhase + Math.PI) * 0.9 - 0.4) * down;
      bodyY -= 0.06 * down;
    } else if (this.action === 'bark') {
      const pulse = Math.sin(Math.min(progress * Math.PI, Math.PI));
      headPitch = -0.35 * pulse; // head up
      bodyPitch = -0.1 * pulse;
      bodyY += 0.04 * pulse;
    } else if (this.action === 'roll') {
      // Barrel roll on the ground — drop the body down so the dog
      // rolls on its back at terrain level instead of mid-air.
      const rollEnv = Math.sin(progress * Math.PI); // 0→1→0 envelope
      bodyRoll = progress * Math.PI * 2;
      bodyY -= rollEnv * 0.25;              // crouch into ground
      bodyPitch = 0;                         // keep body level
      // Lateral drift so the dog visibly scoots sideways
      this.rollLateral = rollEnv * 2.5;
    }

    if (this.jumpProgress > 0 && !this.busy) {
      const jumpT = clamp(this.jumpProgress, 0, 1);
      const airborne = Math.sin(jumpT * Math.PI);
      const reach = Math.sin(Math.min(jumpT * Math.PI * 1.18, Math.PI));
      const tuck = Math.sin(Math.max(0, jumpT - 0.2) / 0.8 * Math.PI);
      const frontSwing = (0.55 + reach * 0.35) * airborne;
      const backSwing = (-0.52 - tuck * 0.28) * airborne;

      d.legs[0].rotation.z = damp(d.legs[0].rotation.z, frontSwing, 18, dt);
      d.legs[1].rotation.z = damp(d.legs[1].rotation.z, frontSwing, 18, dt);
      d.legs[2].rotation.z = damp(d.legs[2].rotation.z, backSwing, 18, dt);
      d.legs[3].rotation.z = damp(d.legs[3].rotation.z, backSwing, 18, dt);
      for (const leg of d.legs) {
        leg.position.y = damp(leg.position.y, -0.28 + airborne * 0.08, 16, dt);
      }

      bodyPitch -= airborne * 0.08;
      bodyY += airborne * 0.04;
      headPitch = -0.12 * airborne;
      headY += airborne * 0.04;
    }

    // Reset rollLateral when not rolling
    if (this.action !== 'roll') this.rollLateral = 0;

    d.body.position.y = bodyY;
    d.body.rotation.z = bodyPitch;
    d.body.rotation.x = bodyRoll;
    d.head.position.y = headY;
    d.head.rotation.z = damp(d.head.rotation.z, headPitch, 12, dt);
    d.head.rotation.y = damp(d.head.rotation.y, headYaw, 8, dt);

    // ---------- Tail wag ----------
    const wagSpeed = 6 + s * 8 + this.wagBoost * 14;
    this.wagPhase += wagSpeed * dt;
    const wagAmp = 0.35 + s * 0.25 + this.wagBoost * 0.5;
    d.tail.rotation.y = Math.sin(this.wagPhase) * wagAmp;
    d.tail.rotation.z = -0.3 + Math.sin(this.wagPhase * 0.5) * 0.1 + s * 0.2;

    // ---------- Floppy ears follow motion ----------
    const earSwing = Math.sin(phase) * 0.12 * s + Math.sin(this.t * 2.3) * 0.03;
    // When bounding, ears flap outward away from the head with each stride
    const earFlapL = runBlend * Math.sin(phase) * 0.5 * s;
    const earFlapR = runBlend * Math.sin(phase + 0.4) * 0.5 * s;
    d.earL.rotation.x = damp(d.earL.rotation.x, 0.18 + earSwing + earFlapL, 16, dt);
    d.earR.rotation.x = damp(d.earR.rotation.x, -0.18 - earSwing - earFlapR, 16, dt);
    const earFlop = -0.1 - s * 0.18 - (this.action === 'sniff' ? 0.25 : 0);
    d.earL.rotation.z = damp(d.earL.rotation.z, earFlop, 16, dt);
    d.earR.rotation.z = damp(d.earR.rotation.z, earFlop, 16, dt);
  }
}
