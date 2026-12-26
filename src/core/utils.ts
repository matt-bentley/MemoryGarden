// Small math / random helpers shared across the game.

/** Deterministic seeded RNG (mulberry32). */
export function makeRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const PLAY_HILL = { x: -12, z: -17, radius: 6.4 };

/** Smooth value-noise-ish height field from layered sines. Cheap & continuous. */
export function terrainHeight(x: number, z: number): number {
  let height = (
    Math.sin(x * 0.14) * Math.cos(z * 0.11) * 0.55 +
    Math.sin(x * 0.05 + 1.7) * Math.cos(z * 0.07 + 0.6) * 1.1 +
    Math.sin((x + z) * 0.21 + 3.1) * 0.18
  );
  const slope = clamp((PLAY_HILL.radius - Math.hypot(x - PLAY_HILL.x, z - PLAY_HILL.z)) / 5, 0, 1);
  height += 1.85 * slope * slope * (3 - 2 * slope);
  const pondDistance = Math.hypot(x - 14, z + 13);
  if (pondDistance < 10) {
    const bank = clamp((pondDistance - 7) / 3, 0, 1);
    const bed = -0.39 + 0.44 * Math.min(1, (pondDistance / 7) ** 2);
    height = lerp(bed, height, bank * bank * (3 - 2 * bank));
  }
  return height;
}

export const WATER_LEVEL = -0.04;

export function pondDepth(x: number, z: number): number {
  return (x - 14) ** 2 + (z + 13) ** 2 < 49 ? Math.max(0, WATER_LEVEL - terrainHeight(x, z)) : 0;
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Exponential damping that is frame-rate independent. */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}

/** Shortest-path angle interpolation. */
export function dampAngle(current: number, target: number, lambda: number, dt: number): number {
  let delta = ((target - current + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return current + delta * (1 - Math.exp(-lambda * dt));
}

export const GARDEN_RADIUS = 34;

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}
