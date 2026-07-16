import { clamp } from '../core/utils';
import type { DogSurfaceOverride } from '../dog/DogController';

export const AUTOMATIC_JUMP_ARC_HALF_LENGTH = 1.85;
export const AUTOMATIC_JUMP_HEIGHT = 1.05;
export const AUTOMATIC_JUMP_LANE_HALF_WIDTH = 1.08;
export const AUTOMATIC_JUMP_CLIP_HALF_WIDTH = 1.85;

/** Evaluate the shared terrain-relative jump arc at an offset from its centre. */
export function automaticJumpSurface(offset: number, groundHeight: number): DogSurfaceOverride | null {
  const start = -AUTOMATIC_JUMP_ARC_HALF_LENGTH;
  const end = AUTOMATIC_JUMP_ARC_HALF_LENGTH;
  if (offset < start || offset > end) return null;

  const progress = clamp((offset - start) / (end - start), 0, 1);
  return {
    y: groundHeight + Math.sin(progress * Math.PI) * AUTOMATIC_JUMP_HEIGHT,
    pitch: -Math.sin((progress - 0.5) * Math.PI) * 0.26,
    jumpProgress: progress,
  };
}