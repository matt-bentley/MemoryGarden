import * as THREE from 'three';
import { dampAngle, terrainHeight } from '../core/utils';
import type { CompanionDog } from '../dog/CompanionDog';
import type { MiniGame, MiniGameAction, MiniGameCallbacks, MiniGameStatus } from './MiniGameTypes';
import { MiniGameSpotPicker } from './MiniGameSpotPicker';

type HideState = 'idle' | 'seek';

const HIDE_DURATION = 45;
const FOUND_DIST = 2.6;
const WARM_DIST = 8;
const CLUE_INTERVAL = 5;

export class HideAndSniffGame implements MiniGame {
  readonly group = new THREE.Group();

  private state: HideState = 'idle';
  private timer = 0;
  private clueTimer = 0;
  private hidePos = new THREE.Vector3();
  private clueRing = new THREE.Group();

  private spotPicker: MiniGameSpotPicker;
  private callbacks: MiniGameCallbacks;
  private getCompanion: () => CompanionDog;

  constructor(spotPicker: MiniGameSpotPicker, callbacks: MiniGameCallbacks, getCompanion: () => CompanionDog) {
    this.spotPicker = spotPicker;
    this.callbacks = callbacks;
    this.getCompanion = getCompanion;

    this.buildClueRing();
    this.group.add(this.clueRing);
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
    const remaining = Math.max(0, HIDE_DURATION - this.timer);
    return {
      label: 'Hide-and-Sniff',
      objective: 'Sniff near your friend',
      remaining,
      urgent: remaining <= 10,
    };
  }

  start(playerPos: THREE.Vector3): void {
    this.cancel();
    const companion = this.getCompanion();
    this.hidePos.copy(this.spotPicker.pickBehindCover(playerPos, {
      minDistance: 29,
      maxDistance: 33,
      awayFrom: playerPos,
      minAwayDistance: 28,
      margin: 1.5,
    }));

    companion.stopFlee();
    companion.position.copy(this.hidePos);
    companion.heading = Math.atan2(playerPos.x - this.hidePos.x, playerPos.z - this.hidePos.z);
    companion.setHome(this.hidePos);

    this.clueRing.position.copy(this.hidePos.clone().setY(terrainHeight(this.hidePos.x, this.hidePos.z) + 0.08));
    this.clueRing.visible = false;
    this.group.visible = true;
    this.state = 'seek';
    this.timer = 0;
    this.clueTimer = 1.5;
    this.callbacks.onToast(`${companion.dog.profile.name} is hiding. Follow your nose!`);
  }

  update(dt: number, time: number, playerPos: THREE.Vector3): void {
    if (!this.isActive) return;

    this.timer += dt;
    if (this.timer >= HIDE_DURATION) {
      this.lose(`${this.getCompanion().dog.profile.name} stayed hidden this round!`);
      return;
    }

    const dist = this.distance2d(playerPos, this.hidePos);
    this.clueTimer -= dt;
    if (this.clueTimer <= 0) {
      this.clueTimer = dist < WARM_DIST ? 3 : CLUE_INTERVAL;
      this.callbacks.onChime(dist < WARM_DIST ? 0.9 : 0.45);
      this.callbacks.onParticles(this.hidePos.clone().setY(terrainHeight(this.hidePos.x, this.hidePos.z) + 0.35), {
        color: dist < WARM_DIST ? '#ffe9a8' : '#7e9160', count: 18, speed: 1.2, gravity: 1.2, size: 0.08, life: 0.8,
      });
    }

    const pulse = dist < WARM_DIST ? 1.15 + Math.sin(time * 6) * 0.12 : 1 + Math.sin(time * 3) * 0.08;
    this.clueRing.visible = dist < WARM_DIST;
    this.clueRing.scale.setScalar(pulse);
    this.clueRing.rotation.y = Math.sin(time * 1.2) * 0.1;

    const companion = this.getCompanion();
    companion.position.copy(this.hidePos);
    companion.position.y = terrainHeight(this.hidePos.x, this.hidePos.z);
    companion.group.position.copy(companion.position);
    const toPlayer = Math.atan2(playerPos.x - companion.position.x, playerPos.z - companion.position.z);
    companion.heading = dampAngle(companion.heading, toPlayer, 3.5, dt);
    companion.group.rotation.y = companion.heading - Math.PI / 2;
    companion.animator.wagBoost = Math.max(companion.animator.wagBoost, dist < WARM_DIST ? 0.9 : 0.25);
  }

  handleAction(action: MiniGameAction, playerPos: THREE.Vector3): boolean {
    if (!this.isActive || action !== 'sniff') return false;

    const companion = this.getCompanion();
    const dist = this.distance2d(playerPos, companion.position);
    if (dist <= FOUND_DIST) {
      this.win(`You sniffed out ${companion.dog.profile.name}! +1 treat!`);
    } else {
      this.callbacks.onChime(dist < WARM_DIST ? 0.55 : 0.25);
      this.callbacks.onToast(dist < WARM_DIST ? 'Warm scent... closer!' : 'Only a faint whiff from here.');
    }
    return true;
  }

  cancel(): void {
    this.state = 'idle';
    this.timer = 0;
    this.clueTimer = 0;
    this.group.visible = false;
    this.clueRing.visible = false;
  }

  private win(message: string): void {
    const companion = this.getCompanion();
    this.callbacks.onWin(message, companion.position.clone().setY(companion.position.y + 0.6));
    this.cancel();
  }

  private lose(message: string): void {
    this.callbacks.onLose(message);
    this.cancel();
  }

  private buildClueRing(): void {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.5, 0.03, 8, 64),
      new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.6 }),
    );
    ring.rotation.x = Math.PI / 2;
    const inner = new THREE.Mesh(
      new THREE.TorusGeometry(0.72, 0.02, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#7e9160', transparent: true, opacity: 0.55 }),
    );
    inner.rotation.x = Math.PI / 2;
    const prints = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 16),
      new THREE.MeshBasicMaterial({ color: '#ffe3a5', transparent: true, opacity: 0.85, depthWrite: false }), 30);
    const stamp = new THREE.Object3D();
    stamp.rotation.x = -Math.PI / 2;
    for (let index = 0; index < 6; index++) {
      const angle = index * Math.PI / 3;
      for (let part = 0; part < 5; part++) {
        const across = part ? (part - 2.5) * 0.092 : 0;
        const radius = part ? 0.94 + Math.abs(across) * 0.48 : 1.135;
        stamp.position.set(radius * Math.sin(angle) + across * Math.cos(angle), 0.015,
          radius * Math.cos(angle) - across * Math.sin(angle));
        stamp.scale.setScalar(part ? 0.042 : 0.114);
        stamp.updateMatrix();
        prints.setMatrixAt(index * 5 + part, stamp.matrix);
      }
    }
    this.clueRing.add(ring, inner, prints);
  }

  private distance2d(a: THREE.Vector3, b: THREE.Vector3): number {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
}