import type * as THREE from 'three';
import type { CompanionDog } from './CompanionDog';

type TagState = 'idle' | 'headstart' | 'chase' | 'won' | 'lost';

const HEAD_START_DURATION = 2.5;
const CHASE_DURATION = 30;
const CATCH_DIST = 2;

/** Orchestrates a game of tag between the player and companion dog. */
export class TagGame {
  private state: TagState = 'idle';
  private timer = 0;
  private companion: CompanionDog | null = null;

  /** Seconds remaining in the chase phase (null when not chasing). */
  remaining: number | null = null;

  onWin: (() => void) | null = null;
  onLose: (() => void) | null = null;
  /** Called when head start ends and chase begins. */
  onChaseStart: (() => void) | null = null;

  get isActive(): boolean {
    return this.state !== 'idle';
  }

  /** True while the player should be frozen (head-start phase). */
  get playerFrozen(): boolean {
    return this.state === 'headstart';
  }

  start(companion: CompanionDog, playerPos: THREE.Vector3): void {
    this.companion = companion;
    this.state = 'headstart';
    this.timer = 0;
    this.remaining = CHASE_DURATION;
    companion.startFlee(playerPos);
  }

  update(dt: number, playerPos: THREE.Vector3): void {
    if (this.state === 'idle' || !this.companion) return;

    this.timer += dt;

    switch (this.state) {
      case 'headstart':
        if (this.timer >= HEAD_START_DURATION) {
          this.state = 'chase';
          this.timer = 0;
          this.onChaseStart?.();
        }
        break;

      case 'chase': {
        this.remaining = Math.max(0, CHASE_DURATION - this.timer);
        const dist = Math.hypot(
          this.companion.position.x - playerPos.x,
          this.companion.position.z - playerPos.z,
        );
        if (dist < CATCH_DIST) {
          this.finish('won');
        } else if (this.timer >= CHASE_DURATION) {
          this.finish('lost');
        }
        break;
      }
    }
  }

  private finish(result: 'won' | 'lost'): void {
    this.state = result;
    this.remaining = null;
    this.companion?.stopFlee();
    this.companion = null;

    // Brief delay then reset to idle and fire callback
    setTimeout(() => {
      const cb = result === 'won' ? this.onWin : this.onLose;
      this.state = 'idle';
      cb?.();
    }, 300);
  }
}
