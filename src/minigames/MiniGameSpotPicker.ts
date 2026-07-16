import * as THREE from 'three';
import { GARDEN_RADIUS, terrainHeight } from '../core/utils';

const POND_X = 14;
const POND_Z = -13;
const POND_RADIUS = 7.6;

export interface ColliderCircle {
  x: number;
  z: number;
  r: number;
}

export interface SpotConstraints {
  near?: THREE.Vector3;
  minDistance?: number;
  maxDistance?: number;
  awayFrom?: THREE.Vector3;
  minAwayDistance?: number;
  existing?: THREE.Vector3[];
  minExistingDistance?: number;
  margin?: number;
}

export class MiniGameSpotPicker {
  private colliders: ColliderCircle[];
  private reserved: (x: number, z: number) => boolean;

  constructor(colliders: ColliderCircle[], reserved: (x: number, z: number) => boolean = () => false) {
    this.colliders = colliders;
    this.reserved = reserved;
  }

  pick(constraints: SpotConstraints = {}): THREE.Vector3 {
    const margin = constraints.margin ?? 1.1;
    const attempts = 80;
    let best: THREE.Vector3 | null = null;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const candidate = this.randomPoint(constraints);
      const clearance = this.clearanceAt(candidate.x, candidate.z, margin);
      if (clearance <= 0) continue;

      const score = this.score(candidate, constraints, clearance);
      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }

    if (best) return best;

    const fallback = constraints.near?.clone() ?? new THREE.Vector3(0, 0, 0);
    const distFromCenter = Math.hypot(fallback.x, fallback.z);
    if (distFromCenter > GARDEN_RADIUS - 3 && distFromCenter > 0.001) {
      const scale = (GARDEN_RADIUS - 3) / distFromCenter;
      fallback.x *= scale;
      fallback.z *= scale;
    }
    fallback.y = terrainHeight(fallback.x, fallback.z);
    return fallback;
  }

  pickBehindCover(seeker: THREE.Vector3, constraints: SpotConstraints = {}): THREE.Vector3 {
    const margin = constraints.margin ?? 1.2;
    const attempts = 180;
    const minDistance = constraints.minDistance ?? 16;
    const maxDistance = constraints.maxDistance ?? 30;
    let best: THREE.Vector3 | null = null;
    let bestScore = -Infinity;

    for (let attempt = 0; attempt < attempts; attempt++) {
      const cover = this.colliders[Math.floor(Math.random() * this.colliders.length)];
      if (!cover) break;

      const coverDx = cover.x - seeker.x;
      const coverDz = cover.z - seeker.z;
      const coverDist = Math.hypot(coverDx, coverDz);
      if (coverDist < minDistance - 4 || coverDist > maxDistance) continue;

      const dirX = coverDx / coverDist;
      const dirZ = coverDz / coverDist;
      const sideX = -dirZ;
      const sideZ = dirX;
      const behindDist = cover.r + margin + 1.2 + Math.random() * 2.4;
      const lateral = (Math.random() - 0.5) * Math.max(1.4, cover.r * 1.8);
      const candidate = this.clampToGarden(
        cover.x + dirX * behindDist + sideX * lateral,
        cover.z + dirZ * behindDist + sideZ * lateral,
      );

      const distFromSeeker = Math.hypot(candidate.x - seeker.x, candidate.z - seeker.z);
      if (distFromSeeker < minDistance || distFromSeeker > maxDistance) continue;

      const clearance = this.clearanceAt(candidate.x, candidate.z, margin);
      if (clearance <= 0) continue;

      const coverLineDist = this.distanceToSegment(cover.x, cover.z, seeker.x, seeker.z, candidate.x, candidate.z);
      const score =
        clearance * 2.5 +
        cover.r * 8 -
        coverLineDist * 2 +
        distFromSeeker * 0.25 -
        Math.abs(distFromSeeker - (minDistance + maxDistance) * 0.5) * 0.15;

      if (score > bestScore) {
        best = candidate;
        bestScore = score;
      }
    }

    return best ?? this.pick({ ...constraints, near: seeker, minDistance, maxDistance, margin });
  }

  clearanceAt(x: number, z: number, margin = 1.1): number {
    if (this.reserved(x, z)) return -Infinity;
    let clearance = GARDEN_RADIUS - margin - Math.hypot(x, z);
    clearance = Math.min(clearance, Math.hypot(x - POND_X, z - POND_Z) - POND_RADIUS - margin);

    for (const collider of this.colliders) {
      const colliderClearance = Math.hypot(x - collider.x, z - collider.z) - collider.r - margin;
      clearance = Math.min(clearance, colliderClearance);
    }

    return clearance;
  }

  private randomPoint(constraints: SpotConstraints): THREE.Vector3 {
    if (constraints.near) {
      const minDistance = constraints.minDistance ?? 6;
      const maxDistance = constraints.maxDistance ?? 22;
      const angle = Math.random() * Math.PI * 2;
      const radius = minDistance + Math.random() * (maxDistance - minDistance);
      const x = constraints.near.x + Math.cos(angle) * radius;
      const z = constraints.near.z + Math.sin(angle) * radius;
      return this.clampToGarden(x, z);
    }

    const angle = Math.random() * Math.PI * 2;
    const radius = Math.sqrt(Math.random()) * (GARDEN_RADIUS - 4);
    return this.clampToGarden(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }

  private clampToGarden(x: number, z: number): THREE.Vector3 {
    const dist = Math.hypot(x, z);
    if (dist > GARDEN_RADIUS - 3 && dist > 0.001) {
      const scale = (GARDEN_RADIUS - 3) / dist;
      x *= scale;
      z *= scale;
    }
    return new THREE.Vector3(x, terrainHeight(x, z), z);
  }

  private score(candidate: THREE.Vector3, constraints: SpotConstraints, clearance: number): number {
    let score = clearance * 3;

    if (constraints.near) {
      const dist = Math.hypot(candidate.x - constraints.near.x, candidate.z - constraints.near.z);
      const minDistance = constraints.minDistance ?? 0;
      const maxDistance = constraints.maxDistance ?? GARDEN_RADIUS;
      if (dist < minDistance || dist > maxDistance) return -Infinity;
      const midpoint = (minDistance + maxDistance) * 0.5;
      score -= Math.abs(dist - midpoint) * 0.2;
    }

    if (constraints.awayFrom) {
      const awayDist = Math.hypot(candidate.x - constraints.awayFrom.x, candidate.z - constraints.awayFrom.z);
      if (awayDist < (constraints.minAwayDistance ?? 0)) return -Infinity;
      score += awayDist * 0.15;
    }

    if (constraints.existing?.length) {
      for (const existing of constraints.existing) {
        const dist = Math.hypot(candidate.x - existing.x, candidate.z - existing.z);
        if (dist < (constraints.minExistingDistance ?? 4)) return -Infinity;
        score += Math.min(dist, 10) * 0.12;
      }
    }

    return score;
  }

  private distanceToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
    const abX = bx - ax;
    const abZ = bz - az;
    const abLenSq = abX * abX + abZ * abZ;
    if (abLenSq <= 0.001) return Math.hypot(px - ax, pz - az);
    const t = Math.max(0, Math.min(1, ((px - ax) * abX + (pz - az) * abZ) / abLenSq));
    return Math.hypot(px - (ax + abX * t), pz - (az + abZ * t));
  }
}