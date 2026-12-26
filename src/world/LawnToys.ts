import * as THREE from 'three';
import { clamp, GARDEN_RADIUS, terrainHeight } from '../core/utils';
import type { AudioManager } from '../core/AudioManager';
import type { DogController } from '../dog/DogController';
import type { ColliderCircle } from '../minigames/MiniGameSpotPicker';
import { surface } from './Surfaces';

export const trampoline = { x: 17.5, z: 15, radius: 1.66, height: 0.32 };
export const swing = { x: 20, z: 5, radius: 3.7 };
export const ballStart = { x: 12, z: 5, radius: 2.7 };
const ballRadius = 0.69;
const ropeLength = 2.8;

export class LawnToys {
  readonly group = new THREE.Group();
  private readonly ball = new THREE.Group();
  private readonly velocity = new THREE.Vector3();
  private readonly pivot = new THREE.Group();
  private readonly mat = new THREE.Group();
  private angularSpeed = 0;
  private touchingTyre = false;
  private touchingBall = false;
  private compression = 0;
  private sprung = false;

  constructor() {
    this.group.add(this.ball, this.pivot, this.mat);
    this.buildBall();
    this.buildSwing();
    this.buildTrampoline();
  }

  private buildBall(): void {
    const { x, z } = ballStart;
    this.ball.position.set(x, terrainHeight(x, z) + ballRadius, z);
    this.ball.rotation.set(0.28, 0, -0.46);
    const panels = new THREE.SphereGeometry(ballRadius, 48, 24).toNonIndexed();
    const colors = ['#ef593c', '#fff9da', '#1baca5', '#fff9da', '#ffc42f', '#fff9da'].map(color => new THREE.Color(color));
    const tint: number[] = [];
    const uv = panels.attributes.uv;
    for (let index = 0; index < uv.count; index += 3) {
      const mid = (uv.getX(index) + uv.getX(index + 1) + uv.getX(index + 2)) / 3;
      const color = uv.getY(index) > 0.93 || uv.getY(index) < 0.07 ? colors[2] : colors[Math.floor(mid * 6)];
      for (let vertex = 0; vertex < 3; vertex++) color.toArray(tint, (index + vertex) * 3);
    }
    panels.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
    const shell = new THREE.Mesh(panels, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.27 }));
    shell.castShadow = true;
    this.ball.add(shell);
  }

  private buildSwing(): void {
    const { x, z } = swing;
    const top = terrainHeight(x, z) + 4.48;
    this.pivot.position.set(x, top, z);
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.043, ropeLength, 10), surface('fabric', '#efd591'));
    rope.position.y = -ropeLength / 2 + 0.6;
    rope.scale.y = 0.58;
    const tyre = new THREE.Mesh(new THREE.TorusGeometry(1.29, 0.208, 12, 52), surface('fabric', '#343239'));
    tyre.position.y = -ropeLength;
    tyre.castShadow = true;
    this.pivot.add(rope, tyre);
    const tread = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 0.095, 0.37), new THREE.MeshStandardMaterial({ color: '#47444a' }), 44);
    for (let index = 0; index < tread.count; index++) {
      const angle = index * Math.PI * 2 / tread.count;
      tread.setMatrixAt(index, new THREE.Matrix4().makeRotationZ(angle).setPosition(1.29 * Math.cos(angle), 1.29 * Math.sin(angle), 0));
    }
    tyre.add(tread);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(1.27, 0.032, 6, 52), new THREE.MeshStandardMaterial({ color: '#ffd17c' }));
    stripe.position.z = 0.21;
    tyre.add(stripe, stripe.clone().translateZ(-0.42));
  }

  private buildTrampoline(): void {
    const { x, z, radius, height } = trampoline;
    this.mat.position.set(x, terrainHeight(x, z) + height, z);
    const canvas = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.12, 48), surface('fabric', '#224958'));
    canvas.position.y = -0.06;
    canvas.receiveShadow = true;
    this.mat.add(canvas);
    for (const [size, thickness, color] of [[radius, 0.14, '#ed743d'], [1.41, 0.032, '#ffdb83'], [0.63, 0.028, '#ffdb83']] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(size, thickness, 10, 54), surface('fabric', color));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.012;
      ring.castShadow = true;
      this.mat.add(ring);
    }
  }

  update(dt: number, dog: DogController, audio: AudioManager, colliders: ColliderCircle[]): void {
    const { x, y, z } = dog.position;
    const onMat = Math.hypot(x - trampoline.x, z - trampoline.z) < trampoline.radius - 0.03;
    const matY = terrainHeight(trampoline.x, trampoline.z) + trampoline.height;
    if (!onMat || (dog.animator.hopTime >= 0 && dog.animator.hopTime < 0.085)) this.sprung = false;
    else if (!this.sprung && y <= matY + 0.001 && !dog.animator.busy) {
      this.sprung = true;
      this.compression = 0.42;
      dog.bounce();
      audio.bounce(1, true);
    }
    this.compression = Math.max(0, this.compression - dt);
    this.mat.position.y = matY - 0.16 * Math.cos((0.42 - this.compression) * 29) * (this.compression / 0.42) ** 2;

    const angle = this.pivot.rotation.x;
    const radial = Math.hypot(x - swing.x, y + 0.76 - this.pivot.position.y + Math.cos(angle) * ropeLength);
    const depth = z - swing.z + Math.sin(angle) * ropeLength;
    const hit = Math.abs(depth) < 0.65 && radial > 0.66 && radial < 2;
    if (hit && !this.touchingTyre) {
      this.angularSpeed = Math.sign(depth || -1) * (1.1 + dog.speed * 0.19);
      audio.bounce(0.65);
    }
    this.touchingTyre = hit;
    this.angularSpeed = (this.angularSpeed - Math.sin(angle) * 7.4 * dt) * Math.exp(-0.88 * dt);
    this.pivot.rotation.x += this.angularSpeed * dt;
    this.updateBall(dt, dog, audio, colliders);
  }

  private updateBall(dt: number, dog: DogController, audio: AudioManager, colliders: ColliderCircle[]): void {
    const center = this.ball.position;
    const speed = this.velocity;
    const dx = center.x - dog.position.x;
    const dz = center.z - dog.position.z;
    const distance = Math.hypot(dx, dz);
    const height = dog.position.y - center.y;
    const touch = distance < ballRadius + 0.53 && height < ballRadius && height > -1.7;
    if (touch && !this.touchingBall) {
      const stomp = height > -0.25;
      const power = stomp ? 10 : 3.6 + dog.speed * 0.92;
      speed.set(distance > 0.05 ? dx / distance : Math.sin(dog.heading), 0,
        distance > 0.05 ? dz / distance : Math.cos(dog.heading)).multiplyScalar(power);
      speed.y = stomp ? 7.8 : 2.2 + dog.speed * 0.28;
      audio.bounce(0.85);
    }
    this.touchingBall = touch;
    if (speed.lengthSq() < 0.001) return;
    speed.y -= 13 * dt;
    center.addScaledVector(speed, dt);
    const reflect = (x: number, z: number, limit: number, inward = false) => {
      const length = Math.hypot(center.x - x, center.z - z);
      if (length < 0.001 || (inward ? length <= limit : length >= limit)) return;
      const normalX = (center.x - x) / length;
      const normalZ = (center.z - z) / length;
      center.x = x + normalX * limit;
      center.z = z + normalZ * limit;
      const impulse = 1.76 * (normalX * speed.x + normalZ * speed.z);
      if (inward ? impulse > 0 : impulse < 0) {
        speed.x -= normalX * impulse;
        speed.z -= normalZ * impulse;
      }
    };
    reflect(0, 0, GARDEN_RADIUS - 1.4, true);
    reflect(14, -13, 8);
    for (const obstacle of colliders) reflect(obstacle.x, obstacle.z, obstacle.r + ballRadius);
    const floor = terrainHeight(center.x, center.z) + ballRadius;
    if (center.y <= floor) {
      center.y = floor;
      if (speed.y < -2 && distance < 12) audio.bounce(clamp(-speed.y / 14, 0.1, 0.6));
      speed.y = speed.y < -1.25 ? -speed.y * 0.56 : 0;
    }
    const drag = Math.exp(-(center.y <= floor ? 1.65 : 0.42) * dt);
    speed.x *= drag;
    speed.z *= drag;
    this.ball.rotateOnWorldAxis(new THREE.Vector3(speed.z, 0, -speed.x).normalize(), Math.hypot(speed.x, speed.z) * dt / ballRadius);
  }
}