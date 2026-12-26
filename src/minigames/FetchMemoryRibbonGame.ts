import * as THREE from 'three';
import { silkRibbon, surface } from '../world/Surfaces';
import { terrainHeight } from '../core/utils';
import type { MiniGame, MiniGameCallbacks, MiniGameStatus } from './MiniGameTypes';
import { MiniGameSpotPicker } from './MiniGameSpotPicker';

type FetchState = 'idle' | 'seekRibbon' | 'returnRibbon';

const FETCH_DURATION = 45;
const RIBBON_DIST = 1.6;
const RETURN_DIST = 2.2;

export class FetchMemoryRibbonGame implements MiniGame {
  readonly group = new THREE.Group();

  private state: FetchState = 'idle';
  private timer = 0;
  private ribbon = new THREE.Group();
  private returnRing = new THREE.Group();
  private ribbonPos = new THREE.Vector3();

  private spotPicker: MiniGameSpotPicker;
  private callbacks: MiniGameCallbacks;
  private getCompanionPosition: () => THREE.Vector3;

  constructor(
    spotPicker: MiniGameSpotPicker,
    callbacks: MiniGameCallbacks,
    getCompanionPosition: () => THREE.Vector3,
  ) {
    this.spotPicker = spotPicker;
    this.callbacks = callbacks;
    this.getCompanionPosition = getCompanionPosition;

    this.buildRibbon();
    this.buildReturnRing();
    this.group.add(this.ribbon, this.returnRing);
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
    const remaining = Math.max(0, FETCH_DURATION - this.timer);
    return {
      label: 'Memory Ribbon',
      objective: this.state === 'seekRibbon' ? 'Fetch the ribbon' : 'Bring it back',
      remaining,
      urgent: remaining <= 10,
    };
  }

  start(playerPos: THREE.Vector3): void {
    this.cancel();
    const companionPos = this.getCompanionPosition();
    this.ribbonPos.copy(this.spotPicker.pick({
      near: companionPos,
      minDistance: 25,
      maxDistance: 33,
      awayFrom: playerPos,
      minAwayDistance: 24,
      margin: 1.3,
    }));

    this.ribbon.position.copy(this.ribbonPos);
    this.returnRing.position.copy(this.groundPos(companionPos));
    this.returnRing.visible = false;
    this.ribbon.visible = true;
    this.group.visible = true;
    this.state = 'seekRibbon';
    this.timer = 0;
    this.callbacks.onToast('Fetch the memory ribbon, then bring it back!');
  }

  update(dt: number, time: number, playerPos: THREE.Vector3): void {
    if (!this.isActive) return;

    this.timer += dt;
    if (this.timer >= FETCH_DURATION) {
      this.lose('The ribbon fluttered away. Try again!');
      return;
    }

    this.ribbon.rotation.y = 0.7 * Math.sin(time * 2.1);
    this.ribbon.position.y = terrainHeight(this.ribbonPos.x, this.ribbonPos.z) + 0.06;

    const companionPos = this.getCompanionPosition();
    this.returnRing.position.copy(this.groundPos(companionPos));
    this.returnRing.rotation.z = time * 0.9;
    const pulse = 1 + Math.sin(time * 5) * 0.08;
    this.returnRing.scale.setScalar(pulse);

    if (this.state === 'seekRibbon') {
      if (this.distance2d(playerPos, this.ribbonPos) <= RIBBON_DIST) {
        this.state = 'returnRibbon';
        this.ribbon.visible = false;
        this.returnRing.visible = true;
        this.callbacks.onChime(0.8);
        this.callbacks.onParticles(this.ribbonPos.clone().setY(this.ribbon.position.y), {
          color: '#f0a94f', count: 34, speed: 2.4, gravity: 2.5, size: 0.1, life: 1,
        });
        this.callbacks.onToast('Got it! Bring the ribbon back.');
      }
    } else if (this.distance2d(playerPos, companionPos) <= RETURN_DIST) {
      this.win('Ribbon returned! +1 treat!');
    }
  }

  cancel(): void {
    this.state = 'idle';
    this.timer = 0;
    this.group.visible = false;
    this.ribbon.visible = false;
    this.returnRing.visible = false;
  }

  private win(message: string): void {
    const companionPos = this.getCompanionPosition();
    this.callbacks.onWin(message, companionPos.clone().setY(terrainHeight(companionPos.x, companionPos.z) + 0.6));
    this.cancel();
  }

  private lose(message: string): void {
    this.callbacks.onLose(message);
    this.cancel();
  }

  private buildRibbon(): void {
    const mat = new THREE.MeshStandardMaterial({ color: '#ffcd60', roughness: 0.31, metalness: 0.52 });
    const hiMat = surface('wood', '#fbf3df');
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.9, 8), hiMat);
    pole.position.y = 0.35;
    pole.castShadow = true;
    const cloth = silkRibbon(0.93, 0.34, '#e74e29');
    cloth.position.y = 0.78;
    const streamer = silkRibbon(0.72, 0.135, '#ffae24');
    streamer.position.y = 0.68;
    streamer.rotation.set(0.2, -0.49, -0.38);
    this.ribbon.add(streamer);
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), mat);
    knot.position.set(0, 0.94, 0);
    knot.castShadow = true;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.8, 0.025, 8, 48),
      new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.75 }),
    );
    ring.rotation.x = Math.PI / 2;
    this.ribbon.add(ring, pole, cloth, knot);
  }

  private buildReturnRing(): void {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.45, 0.035, 8, 64),
      new THREE.MeshBasicMaterial({ color: '#7e9160', transparent: true, opacity: 0.72 }),
    );
    ring.rotation.x = Math.PI / 2;
    this.returnRing.add(ring);
  }

  private groundPos(pos: THREE.Vector3): THREE.Vector3 {
    return new THREE.Vector3(pos.x, terrainHeight(pos.x, pos.z) + 0.06, pos.z);
  }

  private distance2d(a: THREE.Vector3, b: THREE.Vector3): number {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
}