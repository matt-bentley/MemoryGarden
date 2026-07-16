import * as THREE from 'three';
import { terrainHeight } from '../core/utils';
import type { MiniGame, MiniGameAction, MiniGameCallbacks, MiniGameStatus } from './MiniGameTypes';
import { MiniGameSpotPicker } from './MiniGameSpotPicker';

interface DashMound {
  position: THREE.Vector3;
  group: THREE.Group;
  cleared: boolean;
}

type DigDashState = 'idle' | 'digging';

const DIG_DASH_DURATION = 35;
const MOUND_COUNT = 4;
const DIG_DIST = 2;

export class DigDashGame implements MiniGame {
  readonly group = new THREE.Group();

  private state: DigDashState = 'idle';
  private timer = 0;
  private mounds: DashMound[] = [];

  private spotPicker: MiniGameSpotPicker;
  private callbacks: MiniGameCallbacks;

  constructor(spotPicker: MiniGameSpotPicker, callbacks: MiniGameCallbacks) {
    this.spotPicker = spotPicker;
    this.callbacks = callbacks;
    this.group.visible = false;
  }

  get isActive(): boolean {
    return this.state !== 'idle';
  }

  get playerFrozen(): boolean {
    return false;
  }

  get status(): MiniGameStatus | null {
    if (!this.isActive) return null;
    const cleared = this.mounds.filter(mound => mound.cleared).length;
    const remaining = Math.max(0, DIG_DASH_DURATION - this.timer);
    return {
      label: 'Dig Dash',
      objective: `Mounds ${cleared}/${MOUND_COUNT}`,
      remaining,
      urgent: remaining <= 10,
    };
  }

  start(playerPos: THREE.Vector3): void {
    this.cancel();
    const positions: THREE.Vector3[] = [];
    for (let i = 0; i < MOUND_COUNT; i++) {
      const pos = this.spotPicker.pick({
        near: playerPos,
        minDistance: 6,
        maxDistance: 22,
        existing: positions,
        minExistingDistance: 5,
        margin: 1.4,
      });
      positions.push(pos);
      const mound = this.buildMound(pos);
      this.group.add(mound);
      this.mounds.push({ position: pos, group: mound, cleared: false });
    }

    this.group.visible = true;
    this.state = 'digging';
    this.timer = 0;
    this.callbacks.onToast('Dig up every dash mound before time runs out!');
  }

  update(dt: number, time: number, _playerPos: THREE.Vector3): void {
    if (!this.isActive) return;

    this.timer += dt;
    if (this.timer >= DIG_DASH_DURATION) {
      this.lose('Dig Dash time ran out. Try another round!');
      return;
    }

    for (const mound of this.mounds) {
      if (mound.cleared) continue;
      const pulse = 1 + Math.sin(time * 5 + mound.position.x) * 0.04;
      mound.group.scale.set(pulse, 1, pulse);
      mound.group.rotation.y += dt * 0.18;
    }
  }

  handleAction(action: MiniGameAction, playerPos: THREE.Vector3): boolean {
    if (!this.isActive || action !== 'dig') return false;

    const mound = this.nearestMound(playerPos);
    if (!mound) {
      this.callbacks.onToast('No dash mound under these paws.');
      return true;
    }

    mound.cleared = true;
    mound.group.visible = false;
    this.callbacks.onChime(0.75);
    this.callbacks.onParticles(mound.position.clone().setY(terrainHeight(mound.position.x, mound.position.z) + 0.15), {
      color: '#8a6a48', count: 24, speed: 2.1, gravity: 6, size: 0.09, life: 0.8,
    });

    const cleared = this.mounds.filter(item => item.cleared).length;
    if (cleared >= MOUND_COUNT) {
      this.win('Every mound cleared! +1 treat!');
    } else {
      this.callbacks.onToast(`${MOUND_COUNT - cleared} mounds left!`);
    }
    return true;
  }

  cancel(): void {
    this.state = 'idle';
    this.timer = 0;
    for (const mound of this.mounds) {
      this.group.remove(mound.group);
      for (const child of mound.group.children) {
        if (child instanceof THREE.Mesh) {
          child.geometry.dispose();
          if (Array.isArray(child.material)) {
            for (const mat of child.material) mat.dispose();
          } else {
            child.material.dispose();
          }
        }
      }
    }
    this.mounds = [];
    this.group.visible = false;
  }

  private win(message: string): void {
    this.callbacks.onWin(message);
    this.cancel();
  }

  private lose(message: string): void {
    this.callbacks.onLose(message);
    this.cancel();
  }

  private nearestMound(playerPos: THREE.Vector3): DashMound | null {
    let nearest: DashMound | null = null;
    let nearestDist = DIG_DIST;
    for (const mound of this.mounds) {
      if (mound.cleared) continue;
      const dist = Math.hypot(mound.position.x - playerPos.x, mound.position.z - playerPos.z);
      if (dist <= nearestDist) {
        nearest = mound;
        nearestDist = dist;
      }
    }
    return nearest;
  }

  private buildMound(pos: THREE.Vector3): THREE.Group {
    const mound = new THREE.Group();
    mound.position.set(pos.x, terrainHeight(pos.x, pos.z) + 0.02, pos.z);

    const dirtMat = new THREE.MeshStandardMaterial({ color: '#8a6a48', roughness: 0.95 });
    const hiMat = new THREE.MeshStandardMaterial({ color: '#c79a65', roughness: 0.9 });
    const base = new THREE.Mesh(new THREE.SphereGeometry(0.7, 16, 8), dirtMat);
    base.scale.set(1.25, 0.28, 0.82);
    base.castShadow = true;
    base.receiveShadow = true;

    const pebble = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), hiMat);
    pebble.position.set(0.25, 0.18, -0.12);
    pebble.scale.set(1.2, 0.55, 0.8);
    pebble.castShadow = true;

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.92, 0.025, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.58 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.03;

    mound.add(ring, base, pebble);
    return mound;
  }
}