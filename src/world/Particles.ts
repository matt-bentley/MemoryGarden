import * as THREE from 'three';
import { moteTexture } from './Surfaces';

interface Burst {
  points: THREE.Points;
  velocities: Float32Array;
  life: number;
  maxLife: number;
  gravity: number;
}

/** One-shot particle bursts: dirt kicks, sparkle explosions. */
export class Particles {
  group = new THREE.Group();
  private bursts: Burst[] = [];

  burst(pos: THREE.Vector3, opts: { color: string; count: number; speed: number; gravity?: number; size?: number; life?: number }): void {
    const { color, count, speed, gravity = 6, size = 0.09, life = 0.9 } = opts;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = pos.x;
      positions[i * 3 + 1] = pos.y + 0.15;
      positions[i * 3 + 2] = pos.z;
      const a = Math.random() * Math.PI * 2;
      const up = 0.5 + Math.random() * 0.9;
      velocities[i * 3] = Math.cos(a) * speed * (0.3 + Math.random() * 0.7);
      velocities[i * 3 + 1] = up * speed;
      velocities[i * 3 + 2] = Math.sin(a) * speed * (0.3 + Math.random() * 0.7);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color,
      size: size * 1.5,
      map: moteTexture(),
      transparent: true,
      opacity: 1,
      depthWrite: false,
    });
    const points = new THREE.Points(geo, mat);
    this.group.add(points);
    this.bursts.push({ points, velocities, life, maxLife: life, gravity });
  }

  update(dt: number): void {
    for (let b = this.bursts.length - 1; b >= 0; b--) {
      const burst = this.bursts[b];
      burst.life -= dt;
      if (burst.life <= 0) {
        this.group.remove(burst.points);
        burst.points.geometry.dispose();
        (burst.points.material as THREE.Material).dispose();
        this.bursts.splice(b, 1);
        continue;
      }
      const posAttr = burst.points.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        burst.velocities[i * 3 + 1] -= burst.gravity * dt;
        posAttr.setX(i, posAttr.getX(i) + burst.velocities[i * 3] * dt);
        posAttr.setY(i, posAttr.getY(i) + burst.velocities[i * 3 + 1] * dt);
        posAttr.setZ(i, posAttr.getZ(i) + burst.velocities[i * 3 + 2] * dt);
      }
      posAttr.needsUpdate = true;
      (burst.points.material as THREE.PointsMaterial).opacity = burst.life / burst.maxLife;
    }
  }
}
