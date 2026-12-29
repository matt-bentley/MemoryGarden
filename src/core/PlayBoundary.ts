import { clamp, GARDEN_RADIUS } from './utils';

export interface BoundaryPoint {
  x: number;
  z: number;
}

export interface RouteProjection {
  x: number;
  z: number;
  s: number;
  tangentX: number;
  tangentZ: number;
  lateral: number;
  distance: number;
}

export interface RouteProjector {
  project(x: number, z: number, hintS?: number): RouteProjection;
}

export interface PlayBoundary {
  contains(x: number, z: number, margin?: number): boolean;
  clearanceAt(x: number, z: number, margin?: number): number;
  clampPoint(x: number, z: number, margin?: number): BoundaryPoint;
}

export class CirclePlayBoundary implements PlayBoundary {
  private radius: number;
  private centreX: number;
  private centreZ: number;

  constructor(radius = GARDEN_RADIUS, centreX = 0, centreZ = 0) {
    this.radius = radius;
    this.centreX = centreX;
    this.centreZ = centreZ;
  }

  contains(x: number, z: number, margin = 0): boolean {
    return this.clearanceAt(x, z, margin) >= 0;
  }

  clearanceAt(x: number, z: number, margin = 0): number {
    return this.radius - margin - Math.hypot(x - this.centreX, z - this.centreZ);
  }

  clampPoint(x: number, z: number, margin = 0): BoundaryPoint {
    const limit = Math.max(0, this.radius - margin);
    const dx = x - this.centreX;
    const dz = z - this.centreZ;
    const distance = Math.hypot(dx, dz);
    if (distance <= limit || distance <= 0.0001) return { x, z };
    const amount = limit / distance;
    return { x: this.centreX + dx * amount, z: this.centreZ + dz * amount };
  }
}

export class RoutePlayBoundary implements PlayBoundary {
  private route: RouteProjector;
  private halfWidth: number;

  constructor(route: RouteProjector, halfWidth: number) {
    this.route = route;
    this.halfWidth = halfWidth;
  }

  contains(x: number, z: number, margin = 0): boolean {
    return this.clearanceAt(x, z, margin) >= 0;
  }

  clearanceAt(x: number, z: number, margin = 0): number {
    return this.halfWidth - margin - this.route.project(x, z).distance;
  }

  clampPoint(x: number, z: number, margin = 0): BoundaryPoint {
    const projection = this.route.project(x, z);
    const limit = Math.max(0, this.halfWidth - margin);
    if (projection.distance <= limit) return { x, z };
    const lateral = clamp(projection.lateral, -limit, limit);
    const normalX = projection.tangentZ;
    const normalZ = -projection.tangentX;
    return {
      x: projection.x + normalX * lateral,
      z: projection.z + normalZ * lateral,
    };
  }
}

export class UnionPlayBoundary implements PlayBoundary {
  private boundaries: PlayBoundary[];

  constructor(...boundaries: PlayBoundary[]) {
    this.boundaries = boundaries;
  }

  contains(x: number, z: number, margin = 0): boolean {
    return this.boundaries.some(boundary => boundary.contains(x, z, margin));
  }

  clearanceAt(x: number, z: number, margin = 0): number {
    return Math.max(...this.boundaries.map(boundary => boundary.clearanceAt(x, z, margin)));
  }

  clampPoint(x: number, z: number, margin = 0): BoundaryPoint {
    if (this.contains(x, z, margin)) return { x, z };

    let closest = { x, z };
    let closestDistanceSq = Infinity;
    for (const boundary of this.boundaries) {
      const candidate = boundary.clampPoint(x, z, margin);
      const dx = candidate.x - x;
      const dz = candidate.z - z;
      const distanceSq = dx * dx + dz * dz;
      if (distanceSq < closestDistanceSq) {
        closest = candidate;
        closestDistanceSq = distanceSq;
      }
    }
    return closest;
  }
}