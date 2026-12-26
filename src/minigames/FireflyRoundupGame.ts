import * as THREE from 'three';
import { surface } from '../world/Surfaces';
import { GARDEN_RADIUS, terrainHeight } from '../core/utils';
import type { MiniGame, MiniGameAction, MiniGameCallbacks, MiniGameStatus } from './MiniGameTypes';
import { MiniGameSpotPicker } from './MiniGameSpotPicker';

const BARK_RANGE = 6.5;
const BARK_PUSH = 4.2;
const MAX_SWARM_SPEED = 4.8;
const LANTERN_RADIUS = 2.3;
const FIREFLY_COUNT = 11;

export class FireflyRoundupGame implements MiniGame {
  readonly group = new THREE.Group();

  private active = false;
  private lantern = new THREE.Group();
  private swarm = new THREE.Group();
  private lanternPos = new THREE.Vector3();
  private swarmPos = new THREE.Vector3();
  private swarmVelocity = new THREE.Vector3();
  private fireflies: THREE.Sprite[] = [];
  private lanternGlow!: THREE.Object3D;
  private spotPicker: MiniGameSpotPicker;
  private callbacks: MiniGameCallbacks;

  constructor(
    spotPicker: MiniGameSpotPicker,
    callbacks: MiniGameCallbacks,
  ) {
    this.spotPicker = spotPicker;
    this.callbacks = callbacks;
    this.buildLantern();
    this.buildSwarm();
    this.group.add(this.lantern, this.swarm);
    this.group.visible = false;
  }

  get isActive(): boolean {
    return this.active;
  }

  get playerFrozen(): boolean {
    return false;
  }

  get status(): MiniGameStatus | null {
    if (!this.active) return null;
    const distance = this.distance2d(this.swarmPos, this.lanternPos);
    return {
      label: 'Firefly Roundup',
      objective: `Guide the glow to the lantern · ${Math.ceil(distance)}m`,
      remaining: null,
    };
  }

  start(playerPos: THREE.Vector3): void {
    this.cancel();
    this.lanternPos.copy(this.spotPicker.pick({
      near: playerPos,
      minDistance: 14,
      maxDistance: 21,
      margin: 2.1,
    }));
    this.swarmPos.copy(this.spotPicker.pick({
      near: playerPos,
      minDistance: 4,
      maxDistance: 7,
      existing: [this.lanternPos],
      minExistingDistance: 8,
      margin: 1.2,
    }));
    this.swarmVelocity.set(0, 0, 0);

    this.lantern.position.set(
      this.lanternPos.x,
      terrainHeight(this.lanternPos.x, this.lanternPos.z) + 0.03,
      this.lanternPos.z,
    );
    this.swarm.position.set(
      this.swarmPos.x,
      terrainHeight(this.swarmPos.x, this.swarmPos.z) + 1.35,
      this.swarmPos.z,
    );
    this.active = true;
    this.group.visible = true;
    this.callbacks.onToast('Bark behind the fireflies to guide them into the lantern. No rush!', 3600);
  }

  update(dt: number, time: number, _playerPos: THREE.Vector3): void {
    if (!this.active) return;

    const drag = Math.exp(-1.7 * dt);
    this.swarmVelocity.multiplyScalar(drag);
    this.swarmPos.addScaledVector(this.swarmVelocity, dt);
    this.keepSwarmInGarden();

    const groundY = terrainHeight(this.swarmPos.x, this.swarmPos.z);
    this.swarm.position.set(
      this.swarmPos.x,
      groundY + 1.35 + Math.sin(time * 2.2) * 0.12,
      this.swarmPos.z,
    );
    this.animateFireflies(time);

    const lanternPulse = 1 + Math.sin(time * 4) * 0.08;
    this.lanternGlow.scale.setScalar(lanternPulse);
    this.lantern.rotation.y = Math.sin(time * 0.7) * 0.08;

    if (this.distance2d(this.swarmPos, this.lanternPos) <= LANTERN_RADIUS) {
      const rewardPos = this.lanternPos.clone().setY(
        terrainHeight(this.lanternPos.x, this.lanternPos.z) + 1.2,
      );
      this.callbacks.onChime(1);
      this.callbacks.onWin('The lantern is glowing! +1 treat!', rewardPos);
      this.cancel();
    }
  }

  handleAction(action: MiniGameAction, playerPos: THREE.Vector3): boolean {
    if (!this.active || action !== 'bark') return false;

    const distance = this.distance2d(playerPos, this.swarmPos);
    if (distance > BARK_RANGE) {
      this.callbacks.onToast('Move closer to the fireflies before barking.');
      return true;
    }

    const push = new THREE.Vector3(
      this.swarmPos.x - playerPos.x,
      0,
      this.swarmPos.z - playerPos.z,
    );
    if (push.lengthSq() < 0.01) {
      push.set(
        this.lanternPos.x - this.swarmPos.x,
        0,
        this.lanternPos.z - this.swarmPos.z,
      );
    }
    push.normalize().multiplyScalar(BARK_PUSH);
    this.swarmVelocity.add(push);
    if (this.swarmVelocity.length() > MAX_SWARM_SPEED) {
      this.swarmVelocity.setLength(MAX_SWARM_SPEED);
    }

    const progress = 1 - Math.min(1, this.distance2d(this.swarmPos, this.lanternPos) / 24);
    this.callbacks.onChime(0.35 + progress * 0.5);
    this.callbacks.onParticles(this.swarm.position.clone(), {
      color: '#ffe58a', count: 18, speed: 1.3, gravity: 0, size: 0.07, life: 0.85,
    });
    return true;
  }

  cancel(): void {
    this.active = false;
    this.swarmVelocity.set(0, 0, 0);
    this.group.visible = false;
  }

  private buildLantern(): void {
    const frameMat = new THREE.MeshStandardMaterial({ color: '#85542f', metalness: 0.54, roughness: 0.35 });
    const baseMat = surface('stone', '#97937f');
    const glowMat = new THREE.MeshBasicMaterial({
      color: '#ffe7a0',
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
    });

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 0.2, 10), baseMat);
    base.position.y = 0.1;
    base.castShadow = true;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 1.45, 8), frameMat);
    post.position.y = 0.82;
    post.castShadow = true;
    const hook = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.045, 8, 20, Math.PI), frameMat);
    hook.position.set(0.26, 1.5, 0);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.42, 8), glowMat);
    lamp.position.set(0.54, 1.13, 0);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.29, 0.16, 8), frameMat);
    shade.position.set(0.54, 1.42, 0);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.247, 0.18, 0.1, 8), frameMat);
    rim.position.set(0.54, 0.875, 0);
    const ribs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.014, 0.019, 0.46, 8), frameMat, 8);
    for (let index = 0; index < 8; index++) {
      const angle = index * Math.PI / 4;
      ribs.setMatrixAt(index, new THREE.Matrix4().makeTranslation(0.54 + 0.207 * Math.cos(angle), 1.13, 0.207 * Math.sin(angle)));
    }
    this.lantern.add(shade, rim, ribs);
    const light = new THREE.PointLight('#ffd873', 3.2, 7, 2);
    light.position.copy(lamp.position);

    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(LANTERN_RADIUS, 0.035, 8, 64),
      new THREE.MeshBasicMaterial({ color: '#ffe9a8', transparent: true, opacity: 0.72 }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.04;

    this.lanternGlow = lamp;
    this.lantern.add(base, post, hook, lamp, light, ring);
  }

  private buildSwarm(): void {
    const texture = this.createGlowTexture();
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const material = new THREE.SpriteMaterial({
        map: texture,
        color: i % 3 === 0 ? '#fff4bd' : '#ffd85c',
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const firefly = new THREE.Sprite(material);
      const size = 0.32 + (i % 4) * 0.05;
      firefly.scale.set(size, size, size);
      this.fireflies.push(firefly);
      this.swarm.add(firefly);
    }
    const light = new THREE.PointLight('#ffe078', 2.4, 6, 2);
    this.swarm.add(light);
  }

  private animateFireflies(time: number): void {
    for (let i = 0; i < this.fireflies.length; i++) {
      const firefly = this.fireflies[i];
      const angle = time * (0.7 + (i % 3) * 0.13) + i * 2.17;
      const radius = 0.55 + (i % 4) * 0.18;
      firefly.position.set(
        Math.cos(angle) * radius,
        Math.sin(time * (1.5 + (i % 5) * 0.16) + i) * 0.45,
        Math.sin(angle) * radius,
      );
      const twinkle = 0.7 + Math.sin(time * 5 + i * 1.9) * 0.22;
      firefly.material.opacity = twinkle;
    }
  }

  private keepSwarmInGarden(): void {
    const distance = Math.hypot(this.swarmPos.x, this.swarmPos.z);
    const limit = GARDEN_RADIUS - 2.5;
    if (distance <= limit) return;
    const scale = limit / distance;
    this.swarmPos.x *= scale;
    this.swarmPos.z *= scale;
    this.swarmVelocity.multiplyScalar(-0.35);
  }

  private createGlowTexture(): THREE.CanvasTexture {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext('2d')!;
    const gradient = context.createRadialGradient(32, 32, 1, 32, 32, 30);
    gradient.addColorStop(0, 'rgba(255,255,220,1)');
    gradient.addColorStop(0.18, 'rgba(255,226,105,0.95)');
    gradient.addColorStop(1, 'rgba(255,205,65,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
    context.fillStyle = 'rgba(255,255,240,0.74)';
    for (const side of [-1, 1]) {
      context.beginPath();
      context.ellipse(32 + side * 9, 23, 4, 10, side * 0.82, 0, Math.PI * 2);
      context.fill();
    }
    return new THREE.CanvasTexture(canvas);
  }

  private distance2d(a: THREE.Vector3, b: THREE.Vector3): number {
    return Math.hypot(a.x - b.x, a.z - b.z);
  }
}