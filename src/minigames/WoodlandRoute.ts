import * as THREE from 'three';
import { clamp, terrainHeight } from '../core/utils';
import type { RouteProjector, RouteProjection } from '../core/PlayBoundary';

export interface WoodlandRoutePoint {
  position: THREE.Vector3;
  tangent: THREE.Vector2;
  normal: THREE.Vector2;
  s: number;
}

const CONTROL_POINTS = [
  [-31.2, -10.8],
  [-34.6, -12],
  [-41, -15],
  [-50, -20],
  [-61, -19],
  [-70, -11],
  [-73, 0],
  [-70, 11],
  [-61, 20],
  [-50, 21],
  [-41, 16],
  [-34.6, 12],
  [-31.2, 10.8],
] as const;

const SAMPLE_COUNT = 480;

/** Fixed, sampled centreline shared by woodland rendering, collision and racing. */
export class WoodlandRoute implements RouteProjector {
  readonly corridorHalfWidth = 3.1;
  readonly jumpDistances: number[];
  readonly samples: WoodlandRoutePoint[] = [];
  readonly totalLength: number;
  readonly gateDistances: readonly [number, number];

  private curve: THREE.CatmullRomCurve3;

  constructor() {
    this.curve = new THREE.CatmullRomCurve3(
      CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      'centripetal',
    );

    let cumulativeLength = 0;
    let previous = this.curve.getPoint(0);
    for (let sampleIndex = 0; sampleIndex <= SAMPLE_COUNT; sampleIndex++) {
      const t = sampleIndex / SAMPLE_COUNT;
      const point = this.curve.getPoint(t);
      if (sampleIndex > 0) cumulativeLength += point.distanceTo(previous);
      const curveTangent = this.curve.getTangent(t);
      const tangent = new THREE.Vector2(curveTangent.x, curveTangent.z).normalize();
      const normal = new THREE.Vector2(tangent.y, -tangent.x);
      this.samples.push({
        position: new THREE.Vector3(point.x, terrainHeight(point.x, point.z), point.z),
        tangent,
        normal,
        s: cumulativeLength,
      });
      previous = point;
    }

    this.totalLength = cumulativeLength;
    const firstJump = 12;
    const lastJump = this.totalLength - 12;
    this.jumpDistances = Array.from(
      { length: 8 },
      (_, jumpIndex) => THREE.MathUtils.lerp(firstJump, lastJump, jumpIndex / 7),
    );
    this.gateDistances = [
      this.project(-34.6, -12).s,
      this.project(-34.6, 12).s,
    ];
  }

  pointAt(s: number): WoodlandRoutePoint {
    const distance = clamp(s, 0, this.totalLength);
    let low = 0;
    let high = this.samples.length - 1;
    while (low < high - 1) {
      const middle = Math.floor((low + high) * 0.5);
      if (this.samples[middle].s <= distance) low = middle;
      else high = middle;
    }

    const start = this.samples[low];
    const end = this.samples[high];
    const segmentLength = Math.max(end.s - start.s, 0.0001);
    const amount = clamp((distance - start.s) / segmentLength, 0, 1);
    const tangent = start.tangent.clone().lerp(end.tangent, amount).normalize();
    const normal = new THREE.Vector2(tangent.y, -tangent.x);
    const x = THREE.MathUtils.lerp(start.position.x, end.position.x, amount);
    const z = THREE.MathUtils.lerp(start.position.z, end.position.z, amount);
    return {
      position: new THREE.Vector3(x, terrainHeight(x, z), z),
      tangent,
      normal,
      s: distance,
    };
  }

  project(x: number, z: number, hintS?: number): RouteProjection {
    let bestDistanceSq = Infinity;
    let bestScore = Infinity;
    let bestS = 0;
    let bestX = this.samples[0].position.x;
    let bestZ = this.samples[0].position.z;
    let bestTangentX = this.samples[0].tangent.x;
    let bestTangentZ = this.samples[0].tangent.y;

    for (let sampleIndex = 0; sampleIndex < this.samples.length - 1; sampleIndex++) {
      const start = this.samples[sampleIndex];
      const end = this.samples[sampleIndex + 1];
      const segmentX = end.position.x - start.position.x;
      const segmentZ = end.position.z - start.position.z;
      const lengthSq = segmentX * segmentX + segmentZ * segmentZ;
      const amount = lengthSq <= 0.0001
        ? 0
        : clamp(((x - start.position.x) * segmentX + (z - start.position.z) * segmentZ) / lengthSq, 0, 1);
      const projectedX = start.position.x + segmentX * amount;
      const projectedZ = start.position.z + segmentZ * amount;
      const offsetX = x - projectedX;
      const offsetZ = z - projectedZ;
      const distanceSq = offsetX * offsetX + offsetZ * offsetZ;
      const projectedS = THREE.MathUtils.lerp(start.s, end.s, amount);
      const hintPenalty = hintS === undefined ? 0 : Math.min(Math.abs(projectedS - hintS), 12) * 0.0001;
      const score = distanceSq + hintPenalty;
      if (score >= bestScore) continue;

      const segmentLength = Math.sqrt(lengthSq);
      bestScore = score;
      bestDistanceSq = distanceSq;
      bestS = projectedS;
      bestX = projectedX;
      bestZ = projectedZ;
      bestTangentX = segmentLength > 0.0001 ? segmentX / segmentLength : start.tangent.x;
      bestTangentZ = segmentLength > 0.0001 ? segmentZ / segmentLength : start.tangent.y;
    }

    const normalX = bestTangentZ;
    const normalZ = -bestTangentX;
    const lateral = (x - bestX) * normalX + (z - bestZ) * normalZ;
    return {
      x: bestX,
      z: bestZ,
      s: bestS,
      tangentX: bestTangentX,
      tangentZ: bestTangentZ,
      lateral,
      distance: Math.sqrt(bestDistanceSq),
    };
  }

  worldAt(s: number, lateral = 0, heightOffset = 0): THREE.Vector3 {
    const routePoint = this.pointAt(s);
    const x = routePoint.position.x + routePoint.normal.x * lateral;
    const z = routePoint.position.z + routePoint.normal.y * lateral;
    return new THREE.Vector3(x, terrainHeight(x, z) + heightOffset, z);
  }

  headingAt(s: number): number {
    const tangent = this.pointAt(s).tangent;
    return Math.atan2(tangent.x, tangent.y);
  }
}