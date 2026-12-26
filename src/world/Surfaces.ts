import * as THREE from 'three';
import { makeRng } from '../core/utils';

type Finish = 'wood' | 'siding' | 'stone' | 'trail' | 'fabric' | 'earth';
const maps = new Map<Finish, THREE.CanvasTexture>();

function pattern(finish: Finish): THREE.CanvasTexture {
  const cached = maps.get(finish);
  if (cached) return cached;
  const canvas = document.createElement('canvas');
  const size = 512;
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const rng = makeRng(3287);
  const image = context.createImageData(size, size);
  const wood = finish === 'wood' || finish === 'siding';
  for (let row = 0; row < size; row++) {
    const across = row * Math.PI * 2 / size;
    for (let col = 0; col < size; col++) {
      const along = col * Math.PI * 2 / size;
      const offset = (row * size + col) * 4;
      const grain = 2.5 * Math.sin(along * 2 + 4 * Math.sin(across * 3)) + Math.cos(along * 7 + across * 2);
      let value = 202 + 12 * grain + (rng() - 0.5) * 86;
      if (wood) {
        const rings = across * 43 + grain + Math.sin(across * 17);
        value = 215 + 15 * Math.sin(rings) + 13 * Math.sin(rings * 3) + 24 * (rng() - 0.5);
        if (finish === 'siding') {
          if (row % 64 < 3) value *= 0.4;
          else if (row % 64 < 8) value *= 1.18;
          else if (row % 64 > 52) value *= 0.9;
        }
      } else if (finish === 'fabric') {
        value = 212 + 20 * Math.sin(across * 128) + 17 * Math.cos(along * 128) + rng() * 12;
      } else if (finish === 'trail') {
        const track = Math.abs(col / size - 0.5) + grain * 0.006;
        value *= 0.71 + Math.sin(along / 2) * 0.21 + 0.22 * Math.exp(-((track - 0.15) ** 2) * 110);
      }
      image.data.fill(value, offset, offset + 3);
      image.data[offset + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  if (finish === 'earth' || finish === 'trail' || finish === 'stone') {
    for (let index = 0; index < 6500; index++) {
      const radius = 0.3 + rng() ** 4 * (finish === 'trail' ? 4.5 : 2.5);
      context.fillStyle = `hsl(0 0% ${35 + rng() * 65}% / 0.55)`;
      context.beginPath();
      context.ellipse(rng() * size, rng() * size, radius, radius * 0.62, rng() * Math.PI, 0, Math.PI * 2);
      context.fill();
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  maps.set(finish, texture);
  return texture;
}

export function surface(finish: Finish, color: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
  const map = pattern(finish);
  return new THREE.MeshStandardMaterial({
    color, map, bumpMap: map, bumpScale: finish === 'fabric' ? 0.002 : finish === 'trail' ? 0.038 : 0.012,
    roughness: finish === 'wood' ? 0.72 : 0.94,
  });
}

export function weatheredRock(detail = 2): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, detail);
  const positions = geometry.attributes.position;
  const vertex = new THREE.Vector3();
  const colors = [];
  for (let index = 0; index < positions.count; index++) {
    vertex.fromBufferAttribute(positions, index);
    const { x, y, z } = vertex;
    const seam = Math.sin(x * 6 + z * 4 + y * 7) * 0.07 + Math.cos(x * 5 - z * 7) * 0.06;
    const moss = THREE.MathUtils.smoothstep(y + seam * 3, 0.47, 0.93);
    const value = 0.83 + y * 0.17 + seam;
    colors.push(value * (1 - moss * 0.34), value, value * (1 - moss * 0.52));
    positions.setXYZ(index, x * (1 + seam) + y * 0.13, Math.tanh(y * 1.35) + seam, z * (1 - seam));
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function paintedRail(radius: number, length: number, color: string): THREE.Mesh {
  const geometry = new THREE.CylinderGeometry(radius, radius, length, 16, 28);
  const positions = geometry.attributes.position;
  const paint = new THREE.Color(color);
  const ivory = new THREE.Color('#fff6d7');
  const colors: number[] = [];
  for (let index = 0; index < positions.count; index++) {
    const stripe = Math.round(Math.abs(positions.getY(index)) * 28 / length);
    (stripe % 7 < 4 ? paint : ivory).toArray(colors, index * 3);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const material = surface('wood', '#ffffff');
  material.vertexColors = true;
  return new THREE.Mesh(geometry, material);
}

export function soilMound(seed: number): THREE.Mesh {
  const rng = makeRng(seed);
  const shape = new THREE.SphereGeometry(1, 36, 16);
  const positions = shape.attributes.position;
  const vertex = new THREE.Vector3();
  for (let index = 0; index < positions.count; index++) {
    vertex.fromBufferAttribute(positions, index);
    const { x, y, z } = vertex;
    const ridge = Math.sin(x * 13 + z * 6) * Math.sin(z * 14) + Math.cos(x * 17 - z * 9);
    positions.setXYZ(index, x * (0.74 + ridge * 0.038), y * (0.21 + ridge * 0.029) - 0.03, z * (0.61 + ridge * 0.038));
  }
  shape.computeVertexNormals();
  const base = new THREE.Mesh(shape, surface('earth', '#905739'));
  const clods = new THREE.InstancedMesh(weatheredRock(0), surface('earth', '#ffffff'), 64);
  const dummy = new THREE.Object3D();
  for (let index = 0; index < clods.count; index++) {
    const angle = rng() * Math.PI * 2;
    const radius = Math.sqrt(rng()) * 1.16;
    const scale = 0.023 + rng() ** 2 * 0.115;
    dummy.position.set(0.74 * radius * Math.sin(angle), 0.16 * Math.sqrt(Math.max(0, 1 - radius * radius)), 0.61 * radius * Math.cos(angle));
    dummy.scale.set(scale, scale * 0.72, scale * 0.84);
    dummy.rotation.set(rng(), angle, rng());
    dummy.updateMatrix();
    clods.setMatrixAt(index, dummy.matrix);
    clods.setColorAt(index, new THREE.Color(['#794027', '#a67248', '#bd8a5c', '#674430'][index % 4]));
  }
  base.castShadow = base.receiveShadow = clods.castShadow = clods.receiveShadow = true;
  base.add(clods);
  return base;
}

let mote: THREE.CanvasTexture | undefined;

export function moteTexture(): THREE.CanvasTexture {
  if (mote) return mote;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d')!;
  const glow = context.createRadialGradient(32, 32, 0, 32, 32, 32);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.38, '#ffffffe0');
  glow.addColorStop(0.62, '#ffffff42');
  glow.addColorStop(1, '#ffffff00');
  context.fillStyle = glow;
  context.fillRect(0, 0, 64, 64);
  mote = new THREE.CanvasTexture(canvas);
  return mote;
}

export function silkRibbon(length: number, width: number, color: string): THREE.Mesh {
  const cloth = new THREE.PlaneGeometry(1, 1, 20, 8);
  const positions = cloth.attributes.position;
  const colors: number[] = [];
  const dye = new THREE.Color(color);
  const stitch = new THREE.Color('#ffdf92');
  for (let index = 0; index < positions.count; index++) {
    const along = positions.getX(index) + 0.5;
    const across = positions.getY(index);
    const notch = (1 - 2 * Math.abs(across)) * along ** 6 * 0.21;
    positions.setXYZ(index, (along - notch) * length, across * width - along ** 2 * length * 0.24,
      Math.sin(along * 8 + across * 0.76) * width * Math.sqrt(along) * 0.38);
    (Math.abs(across) === 0.5 ? stitch : dye).toArray(colors, index * 3);
  }
  cloth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  cloth.computeVertexNormals();
  const fabric = surface('fabric', '#ffffff');
  fabric.side = THREE.DoubleSide;
  fabric.vertexColors = true;
  const ribbon = new THREE.Mesh(cloth, fabric);
  ribbon.castShadow = true;
  return ribbon;
}