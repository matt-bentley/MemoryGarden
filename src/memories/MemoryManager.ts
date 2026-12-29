import * as THREE from 'three';
import { moteTexture, soilMound, surface } from '../world/Surfaces';
import { type MemoryData, SaveStore } from '../core/SaveStore';
import { pondDepth, terrainHeight } from '../core/utils';

interface MemoryVisual {
  data: MemoryData;
  group: THREE.Group;
  sparkles: THREE.Points;
  sparkleMat: THREE.PointsMaterial;
  wisps: THREE.Mesh[];
  mound?: THREE.Mesh;
  envelope: THREE.Group;
}

interface Ping {
  ring: THREE.Mesh;
  beam: THREE.Mesh;
  age: number;
  duration: number;
}

const SNIFF_RANGE = 1.8;
const SCENT_RANGE = 9;

/**
 * Owns memory markers in the world: scent wisps + sparkles that intensify
 * with proximity, dirt mounds for buried ones, reveal logic.
 */
export class MemoryManager {
  group = new THREE.Group();
  memories: MemoryVisual[] = [];
  private store: SaveStore;
  private pings: Ping[] = [];
  private midnight = false;
  /** 0..1 how close the dog is to the nearest unfound memory. */
  proximity = 0;
  nearest: MemoryVisual | null = null;

  onReveal: ((m: MemoryData) => void) | null = null;

  constructor(store: SaveStore) {
    this.store = store;
  }

  setMidnight(enabled: boolean): void {
    this.midnight = enabled;
    for (const visual of this.memories) visual.group.visible = this.available(visual.data);
    for (const ping of this.pings) ping.age = ping.duration;
  }

  private available(data: MemoryData): boolean {
    return this.midnight || !data.midnightOnly || !!data.found;
  }

  get hasDiscoverable(): boolean {
    return this.memories.some(visual => !visual.data.found && this.available(visual.data));
  }

  async load(): Promise<void> {
    const items = await this.store.loadAll();
    for (const item of items) this.addVisual(item);
  }

  async add(data: MemoryData): Promise<void> {
    await this.store.save(data);
    this.addVisual(data);
  }

  async remove(id: string): Promise<void> {
    await this.store.delete(id);
    const idx = this.memories.findIndex((m) => m.data.id === id);
    if (idx >= 0) {
      const visual = this.memories[idx].group;
      this.group.remove(visual);
      this.disposeVisual(visual);
      this.memories.splice(idx, 1);
    }
  }

  private disposeVisual(group: THREE.Object3D): void {
    group.traverse(object => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
      if (object instanceof THREE.InstancedMesh) object.dispose();
      object.geometry.dispose();
      object.material.dispose();
    });
  }

  private makeEnvelope(): THREE.Group {
    const envelope = new THREE.Group();
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.37, 0.035), surface('fabric', '#ffdfaa'));
    const fold = new THREE.Shape();
    fold.moveTo(-0.29, 0.185);
    fold.lineTo(0, -0.035);
    fold.lineTo(0.29, 0.185);
    fold.closePath();
    const flap = new THREE.Mesh(new THREE.ExtrudeGeometry(fold, { depth: 0.012, bevelEnabled: false }), surface('fabric', '#fff6d7'));
    flap.position.z = 0.018;
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.07, 0.026, 24),
      new THREE.MeshStandardMaterial({ color: '#b52e1e', roughness: 0.36 }));
    seal.rotation.x = Math.PI / 2;
    seal.position.set(0, -0.025, 0.044);
    const emboss = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.006, 6, 24),
      new THREE.MeshStandardMaterial({ color: '#fcac54', metalness: 0.45 }));
    emboss.position.set(0, -0.025, 0.058);
    envelope.add(paper, flap, seal, emboss);
    envelope.visible = false;
    return envelope;
  }

  private addVisual(data: MemoryData): void {
    const g = new THREE.Group();
    g.visible = this.available(data);
    const y = terrainHeight(data.x, data.z);
    g.position.set(data.x, y + pondDepth(data.x, data.z), data.z);

    // Sparkle particles hovering above the spot
    const count = 26;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.9;
      positions[i * 3] = Math.cos(a) * r;
      positions[i * 3 + 1] = 0.2 + Math.random() * 1.4;
      positions[i * 3 + 2] = Math.sin(a) * r;
    }
    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const sparkleMat = new THREE.PointsMaterial({
      color: '#ffe9a8',
      map: moteTexture(),
      size: 0.16,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const sparkles = new THREE.Points(sparkGeo, sparkleMat);
    g.add(sparkles);

    // Soft pulsing glow ring on the ground + a floating heart hint
    const wisps: THREE.Mesh[] = [];
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.95, 32),
      new THREE.MeshBasicMaterial({
        color: '#ffe9a8',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.userData.phase = 0;
    ring.userData.isRing = true;
    wisps.push(ring);
    g.add(ring);

    const envelope = this.makeEnvelope();
    g.add(envelope);
    const visual: MemoryVisual = { data, group: g, sparkles, sparkleMat, wisps, envelope };

    if (data.buried && !data.found) {
      // Subtle disturbed-earth mound
      const mound = soilMound(Math.round(data.x * 100 + data.z * 71));
      mound.scale.setScalar(0.78);
      g.add(mound);
      visual.mound = mound;
    }

    this.memories.push(visual);
    this.group.add(g);
  }

  /** Called after digging/sniffing succeeds. */
  private async reveal(v: MemoryVisual): Promise<void> {
    v.data.found = true;
    await this.store.save(v.data);
    if (v.mound) {
      v.group.remove(v.mound);
      this.disposeVisual(v.mound);
      v.mound = undefined;
    }
    this.onReveal?.(v.data);
  }

  /** Try to sniff — returns 'revealed' | 'buried' | null */
  trySniff(pos: THREE.Vector3): 'revealed' | 'buried' | null {
    const v = this.findInRange(pos, SNIFF_RANGE);
    if (!v) return null;
    if (v.data.buried && !v.data.found) return 'buried';
    this.reveal(v);
    return 'revealed';
  }

  /**
   * Scent ping: big expanding ring + light beam at the nearest unfound
   * memory, so a sniff always points you somewhere.
   * Returns the pinged memory (or null if everything is found).
   */
  ping(pos: THREE.Vector3): MemoryData | null {
    let best: MemoryVisual | null = null;
    let bestD = Infinity;
    for (const v of this.memories) {
      if (v.data.found || !this.available(v.data)) continue;
      const d = Math.hypot(pos.x - v.data.x, pos.z - v.data.z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    if (!best) return null;

    const y = terrainHeight(best.data.x, best.data.z);

    // Expanding ground ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 48),
      new THREE.MeshBasicMaterial({
        color: '#ffdf8a',
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(best.data.x, y + 0.08, best.data.z);
    this.group.add(ring);

    // Vertical light beam so it's visible behind bushes/over hills
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.5, 7, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: '#ffe9a8',
        transparent: true,
        opacity: 0.7,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      }),
    );
    beam.position.set(best.data.x, y + 3.5, best.data.z);
    this.group.add(beam);

    this.pings.push({ ring, beam, age: 0, duration: 2.4 });
    return best.data;
  }

  /** Try to dig — returns the memory if one was dug up. */
  tryDig(pos: THREE.Vector3): MemoryData | null {
    const v = this.findInRange(pos, SNIFF_RANGE);
    if (!v || !v.data.buried || v.data.found) return null;
    this.reveal(v);
    return v.data;
  }

  /** Re-open an already found memory when sniffed again. */
  private findInRange(pos: THREE.Vector3, range: number): MemoryVisual | null {
    let best: MemoryVisual | null = null;
    let bestD = range;
    for (const v of this.memories) {
      if (!this.available(v.data)) continue;
      const d = Math.hypot(pos.x - v.data.x, pos.z - v.data.z);
      if (d < bestD) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  update(dt: number, time: number, dogPos: THREE.Vector3): void {
    // Animate scent pings: ring expands wide, beam pulses then both fade
    for (let i = this.pings.length - 1; i >= 0; i--) {
      const p = this.pings[i];
      p.age += dt;
      const t = p.age / p.duration;
      if (t >= 1) {
        this.group.remove(p.ring, p.beam);
        p.ring.geometry.dispose();
        (p.ring.material as THREE.Material).dispose();
        p.beam.geometry.dispose();
        (p.beam.material as THREE.Material).dispose();
        this.pings.splice(i, 1);
        continue;
      }
      // Ring: expand from 1 → 7 with ease-out, fade in last half
      const grow = 1 + (1 - Math.pow(1 - t, 3)) * 6;
      p.ring.scale.set(grow, grow, 1);
      (p.ring.material as THREE.MeshBasicMaterial).opacity = 0.95 * (1 - Math.max(0, t - 0.4) / 0.6);
      // Beam: gentle pulse, fade out
      const pulse = 1 + Math.sin(p.age * 9) * 0.12;
      p.beam.scale.set(pulse, 1, pulse);
      (p.beam.material as THREE.MeshBasicMaterial).opacity = 0.7 * (1 - t);
    }

    let bestProx = 0;
    let nearest: MemoryVisual | null = null;
    for (const v of this.memories) {
      if (!v.group.visible) continue;
      const d = Math.hypot(dogPos.x - v.data.x, dogPos.z - v.data.z);
      const prox = Math.max(0, 1 - d / SCENT_RANGE);
      const isUnfound = !v.data.found;
      const effectiveProx = isUnfound ? prox : prox * 0.25; // found ones glow faintly
      v.envelope.visible = isUnfound && !v.data.buried && prox > 0;
      v.envelope.position.y = 1.12 + Math.sin(time * 1.9 + v.data.z) * 0.083;
      v.envelope.rotation.set(-0.12, Math.atan2(dogPos.x - v.data.x, dogPos.z - v.data.z), 0.11 * Math.sin(time * 1.5));
      v.envelope.scale.setScalar(THREE.MathUtils.smoothstep(prox, 0.02, 0.51));
      v.sparkles.visible = prox > 0;
      for (const wisp of v.wisps) wisp.visible = prox > 0;
      if (!prox) continue;

      if (isUnfound && prox > bestProx) {
        bestProx = prox;
        nearest = v;
      }

      // Sparkles: fade in with proximity, twinkle, slow spin
      v.sparkleMat.opacity = effectiveProx * (0.55 + Math.sin(time * 3.1 + v.data.x) * 0.25);
      v.sparkles.rotation.y = time * 0.4;
      const posAttr = v.sparkles.geometry.attributes.position;
      for (let i = 0; i < posAttr.count; i++) {
        let y = posAttr.getY(i) + dt * 0.35;
        if (y > 1.7) y = 0.15;
        posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;

      // Glow ring pulses gently
      for (const w of v.wisps) {
        const mat = w.material as THREE.MeshBasicMaterial;
        const pulse = 0.5 + Math.sin(time * 2.4 + v.data.x) * 0.5;
        mat.opacity = effectiveProx * (0.25 + pulse * 0.3);
        const s = 1 + pulse * 0.18;
        w.scale.set(s, s, 1);
      }
    }
    this.proximity = bestProx;
    this.nearest = nearest;
  }

  get all(): MemoryData[] {
    return this.memories.map((m) => m.data);
  }
}
