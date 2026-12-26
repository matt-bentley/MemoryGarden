import * as THREE from 'three';
import { makeRng } from '../core/utils';

function leafSpray(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(311);
  for (let sprig = 0; sprig < 9; sprig++) {
    const angle = sprig * 2.4;
    for (let leaf = 0; leaf < 12; leaf++) {
      const distance = rng() * 44;
      const offset = (rng() - 0.5) * 25;
      const left = 64 + Math.cos(angle) * distance - Math.sin(angle) * offset;
      const top = 64 + Math.sin(angle) * distance + Math.cos(angle) * offset;
      const lightness = 53 + rng() * 32 + distance * 0.32;
      ctx.fillStyle = `hsl(0 0% ${lightness}%)`;
      ctx.beginPath();
      ctx.ellipse(left, top, 6 + rng() * 7, 3 + rng() * 3, angle + offset * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 2;
  return texture;
}

export class Canopy extends THREE.InstancedMesh {
  private static leaves = new THREE.MeshLambertMaterial({
    map: leafSpray(), alphaTest: 0.4, side: THREE.DoubleSide,
  });
  private rng = makeRng(527);
  private sprays: number;

  constructor(crowns: number, sprays: number) {
    super(new THREE.PlaneGeometry(), Canopy.leaves, crowns * sprays);
    this.sprays = sprays;
    this.count = 0;
    this.receiveShadow = true;
  }

  addCrown(anchor: THREE.Object3D, color: THREE.ColorRepresentation, radius: number): void {
    const dummy = new THREE.Object3D();
    const center = anchor.getWorldPosition(new THREE.Vector3());
    const size = anchor.getWorldScale(new THREE.Vector3()).multiplyScalar(radius);
    const tint = new THREE.Color(color);
    const highlight = tint.clone().lerp(new THREE.Color('#ffde72'), 0.24);
    const shade = new THREE.Color();
    for (let index = 0; index < this.sprays; index++) {
      const angle = index * 2.4;
      const height = (index + 0.5) * 2 / this.sprays - 1;
      const width = Math.sqrt(1 - height * height);
      dummy.position.set(Math.cos(angle) * width, height, Math.sin(angle) * width)
        .multiply(size).multiplyScalar(0.82 + this.rng() * 0.28).add(center);
      dummy.rotation.set((this.rng() - 0.5) * 2, -angle + Math.PI / 2, this.rng() * Math.PI, 'YXZ');
      dummy.scale.setScalar((0.62 + this.rng() * 0.53) * size.x);
      dummy.updateMatrix();
      shade.copy(tint).lerp(highlight, Math.max(0, height))
        .multiplyScalar((1.08 + height * 0.48) * (0.8 + this.rng() * 0.6));
      this.setMatrixAt(this.count, dummy.matrix);
      this.setColorAt(this.count++, shade);
    }
  }
}