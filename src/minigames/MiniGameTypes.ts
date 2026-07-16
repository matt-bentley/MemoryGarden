import type * as THREE from 'three';

export type MiniGameAction = 'sniff' | 'dig' | 'bark' | 'roll';

export interface MiniGameStatus {
  label: string;
  objective: string;
  remaining: number | null;
  elapsed?: number;
  urgent?: boolean;
}

export interface MiniGameCallbacks {
  onWin: (message: string, position?: THREE.Vector3) => void;
  onLose: (message: string) => void;
  onToast: (message: string, ms?: number) => void;
  onChime: (intensity: number) => void;
  onParticles: (position: THREE.Vector3, opts: { color: string; count: number; speed: number; gravity?: number; size?: number; life?: number }) => void;
}

export interface MiniGame {
  readonly group: THREE.Group;
  readonly isActive: boolean;
  readonly playerFrozen: boolean;
  readonly status: MiniGameStatus | null;

  update(dt: number, time: number, playerPos: THREE.Vector3): void;
  handleAction?(action: MiniGameAction, playerPos: THREE.Vector3): boolean;
  cancel(): void;
}