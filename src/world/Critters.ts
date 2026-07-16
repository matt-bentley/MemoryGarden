import * as THREE from 'three';
import { terrainHeight, GARDEN_RADIUS, makeRng } from '../core/utils';

interface Butterfly {
  group: THREE.Group;
  wingL: THREE.Mesh;
  wingR: THREE.Mesh;
  angle: number;
  radius: number;
  cx: number;
  cz: number;
  speed: number;
  height: number;
  phase: number;
  scatter: number; // >0 while fleeing
}

interface Bird {
  group: THREE.Group;
  angle: number;
  radius: number;
  height: number;
  speed: number;
}

/** Butterflies that flutter around flowers and birds that circle overhead. */
export class Critters {
  group = new THREE.Group();
  private butterflies: Butterfly[] = [];
  private birds: Bird[] = [];

  constructor() {
    const rng = makeRng(555);
    const wingColors = ['#ff7eb6', '#ffd166', '#8ecae6', '#c77dff', '#ff9770'];
    for (let i = 0; i < 12; i++) {
      const color = wingColors[Math.floor(rng() * wingColors.length)];
      const b = this.makeButterfly(color);
      b.cx = (rng() * 2 - 1) * (GARDEN_RADIUS - 6);
      b.cz = (rng() * 2 - 1) * (GARDEN_RADIUS - 6);
      b.angle = rng() * Math.PI * 2;
      b.radius = 1.5 + rng() * 3;
      b.speed = 0.5 + rng() * 0.8;
      b.height = 0.7 + rng() * 1.2;
      b.phase = rng() * Math.PI * 2;
      this.butterflies.push(b);
      this.group.add(b.group);
    }
    for (let i = 0; i < 4; i++) {
      const bird = this.makeBird(rng() < 0.5 ? '#5a6a75' : '#8a5a3a');
      bird.angle = rng() * Math.PI * 2;
      bird.radius = 18 + rng() * 20;
      bird.height = 14 + rng() * 10;
      bird.speed = 0.12 + rng() * 0.1;
      this.birds.push(bird);
      this.group.add(bird.group);
    }
  }

  private makeButterfly(color: string): Butterfly {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const wingGeo = new THREE.CircleGeometry(0.14, 6);
    wingGeo.translate(0.13, 0, 0);
    const wingL = new THREE.Mesh(wingGeo, mat);
    const wingR = new THREE.Mesh(wingGeo, mat);
    wingR.rotation.z = Math.PI;
    wingL.rotation.x = wingR.rotation.x = -Math.PI / 2;
    const body = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.02, 0.12, 2, 4),
      new THREE.MeshBasicMaterial({ color: '#333' }),
    );
    body.rotation.x = Math.PI / 2;
    group.add(wingL, wingR, body);
    group.scale.setScalar(1.2);
    return { group, wingL, wingR, angle: 0, radius: 2, cx: 0, cz: 0, speed: 1, height: 1, phase: 0, scatter: 0 };
  }

  private makeBird(color: string): Bird {
    const group = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const wing = new THREE.PlaneGeometry(0.9, 0.28);
    const l = new THREE.Mesh(wing, mat);
    const r = new THREE.Mesh(wing, mat);
    l.position.x = -0.45;
    r.position.x = 0.45;
    group.add(l, r);
    group.userData.wings = [l, r];
    return { group, angle: 0, radius: 20, height: 15, speed: 0.15 };
  }

  /** Make nearby butterflies scatter (e.g. when the dog barks). */
  scatterFrom(x: number, z: number): void {
    for (const b of this.butterflies) {
      const d = Math.hypot(b.group.position.x - x, b.group.position.z - z);
      if (d < 12) b.scatter = 2.5;
    }
  }

  update(dt: number, time: number): void {
    for (const b of this.butterflies) {
      const flap = Math.sin(time * 18 + b.phase) * 0.9;
      b.wingL.rotation.y = flap * 0.7;
      b.wingR.rotation.y = -flap * 0.7;
      const speedMul = b.scatter > 0 ? 3.2 : 1;
      const heightAdd = b.scatter > 0 ? b.scatter * 1.6 : 0;
      if (b.scatter > 0) b.scatter -= dt;
      b.angle += b.speed * speedMul * dt;
      const x = b.cx + Math.cos(b.angle) * b.radius;
      const z = b.cz + Math.sin(b.angle) * b.radius;
      const y = terrainHeight(x, z) + b.height + Math.sin(time * 2.2 + b.phase) * 0.3 + heightAdd;
      b.group.position.set(x, y, z);
      b.group.rotation.y = -b.angle;
    }
    for (const bird of this.birds) {
      bird.angle += bird.speed * dt;
      bird.group.position.set(
        Math.cos(bird.angle) * bird.radius,
        bird.height + Math.sin(time * 0.7) * 1.5,
        Math.sin(bird.angle) * bird.radius,
      );
      bird.group.rotation.y = -bird.angle;
      const wings = bird.group.userData.wings as THREE.Mesh[];
      const flap = Math.sin(time * 6) * 0.5;
      wings[0].rotation.z = flap;
      wings[1].rotation.z = -flap;
    }
  }
}
