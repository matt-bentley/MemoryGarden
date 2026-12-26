import * as THREE from 'three';
import { makeRng } from '../core/utils';

function firSpray(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d')!;
  const rng = makeRng(4242);
  context.fillStyle = '#90958a';
  context.fillRect(125, 0, 6, 249);
  for (let sprig = 0; sprig < 58; sprig++) {
    const start = sprig * 4 - 20;
    const side = sprig % 2 ? 1 : -1;
    const width = (78 + rng() * 31) * (1 - (sprig / 60) ** 3);
    const reach = 27 + rng() * 29;
    for (let index = 0; index < 85; index++) {
      const along = index / 85;
      const x = 128 + side * width * along;
      const y = start + reach * along ** 1.4;
      const light = 61 + along * 22 + rng() * 16;
      context.strokeStyle = `hsl(68 15% ${light}%)`;
      context.lineWidth = 1.5 + rng() * 2.6;
      context.beginPath();
      context.moveTo(x, y);
      context.lineTo(x + side * (4 + rng() * 14), y + (index % 2 ? -5 : 15) * rng());
      context.stroke();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.anisotropy = 2;
  return texture;
}

export const firNeedles = firSpray();

function leafSpray(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const rng = makeRng(311);
  ctx.translate(128, 128);
  for (let sprig = 0; sprig < 15; sprig++) {
    ctx.rotate(2.4);
    const length = 67 + rng() * 37;
    ctx.fillStyle = '#666251';
    ctx.fillRect(0, -1, length, 2);
    for (let leaf = 0; leaf < 14; leaf++) {
      const distance = (leaf + 1) * length / 14;
      const size = 14 + rng() * 17;
      const light = 49 + rng() * 30 + distance * 0.18;
      ctx.save();
      ctx.translate(distance, 0);
      ctx.rotate((leaf % 2 ? -1 : 1) * (0.43 + rng() * 0.95));
      const tint = ctx.createLinearGradient(0, -size * 0.28, 0, size * 0.28);
      tint.addColorStop(0, `hsl(55 22% ${light}%)`);
      tint.addColorStop(0.52, `hsl(65 10% ${light + 7}%)`);
      tint.addColorStop(0.54, `hsl(65 15% ${light - 13}%)`);
      tint.addColorStop(1, `hsl(58 8% ${light}%)`);
      ctx.fillStyle = tint;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.bezierCurveTo(size * 0.25, -size * 0.39, size * 0.64, -size * 0.26, size, 0);
      ctx.bezierCurveTo(size * 0.53, size * 0.34, size * 0.23, size * 0.26, 0, 0);
      ctx.fill();
      ctx.restore();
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
      dummy.scale.setScalar(((this.sprays < 40 ? 0.74 : 0.51) + this.rng() * 0.53) * size.x);
      dummy.updateMatrix();
      shade.copy(tint).lerp(highlight, Math.max(0, height))
        .multiplyScalar((1.18 + height * 0.52) * (0.76 + this.rng() * 0.68));
      this.setMatrixAt(this.count, dummy.matrix);
      this.setColorAt(this.count++, shade);
    }
  }
}