import * as THREE from 'three';
import { makeRng } from '../core/utils';
import { Storybook } from './Storybook';
import type { Adventure } from './Adventures';

type View = Adventure['id'] | 'garden';
const paintings = new Map<View, THREE.CanvasTexture>();

function vista(view: View): THREE.CanvasTexture {
  const cached = paintings.get(view);
  if (cached) return cached;
  const rng = makeRng(812);
  const garden = view === 'garden';
  const forest = view === 'tree' || garden;
  const cave = view === 'falls';
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 512;
  const brush = canvas.getContext('2d')!;
  const sky = brush.createLinearGradient(0, 30, 0, 512);
  sky.addColorStop(0, garden ? '#65bceb' : cave ? '#13305b' : forest ? '#347a50' : '#311627');
  sky.addColorStop(0.56, cave ? '#74ffff' : '#ffeda0');
  sky.addColorStop(0.61, forest ? '#cedb57' : cave ? '#257db0' : '#ba652b');
  sky.addColorStop(1, forest ? '#345628' : '#180f23');
  brush.fillStyle = sky;
  brush.fillRect(0, 0, 512, 512);
  for (let layer = 0; layer < 4; layer++) {
    const edge = 35 + layer * 51;
    const ground = 291 + layer * 26;
    brush.globalAlpha = 0.34 + layer * 0.2;
    for (const side of [-1, 1]) {
      const x = 256 + edge * side;
      if (forest) {
        for (let branch = 0; branch < 5; branch++) {
          const base = x + side * rng() * 132;
          const height = 90 + rng() * 95 + layer * 59;
          brush.fillStyle = '#493023';
          brush.fillRect(base, ground - height, 7 + layer * 7, height);
          for (let leaf = 0; leaf < 145; leaf++) {
            brush.fillStyle = leaf % 3 ? '#234730' : '#849a35';
            brush.beginPath();
            brush.arc(base + (rng() - 0.5) * 150, ground - height + rng() * 88, rng() * 16, 0, 2 * Math.PI);
            brush.fill();
          }
        }
      } else if (cave) {
        for (let shard = 0; shard < 8; shard++) {
          const tip = x + side * rng() * 110;
          brush.fillStyle = shard % 2 ? '#172451' : '#2978ab';
          brush.beginPath();
          brush.moveTo(tip - 31, ground);
          brush.lineTo(tip, ground - rng() * 295);
          brush.lineTo(tip + 41, ground);
          brush.fill();
        }
      } else {
        brush.strokeStyle = '#3a1e15';
        brush.lineWidth = 10 + layer * 5;
        brush.beginPath();
        brush.moveTo(x, ground);
        brush.lineTo(x, ground - edge * 1.85);
        brush.lineTo(256, ground - edge * 1.85);
        brush.stroke();
      }
    }
  }
  brush.globalAlpha = 1;
  for (let index = 0; index < 210; index++) {
    const distance = index / 210;
    const centre = 256 + Math.sin(distance * 6) * (forest ? 34 : 6);
    const width = 9 + distance * 107;
    brush.fillStyle = cave ? '#5ac9df' : forest ? '#e6bf6e' : '#ba6d38';
    brush.fillRect(centre - width - rng() * 6, 302 + index, width * 2 + rng() * 10, 1);
    for (let spot = 0; spot < 16; spot++) {
      const x = centre + (spot % 2 ? -1 : 1) * (width + rng() * 180);
      brush.fillStyle = rng() > 0.93 ? '#fff1ad' : forest ? '#667929' : '#37202b';
      brush.fillRect(x, 302 + index, 1 + distance * 6, 1 + distance * 5);
    }
  }
  const light = brush.createRadialGradient(256, 287, 0, 256, 276, 276);
  light.addColorStop(0, cave ? '#e0ffff' : '#fffad0');
  light.addColorStop(0.23, cave ? '#54faff33' : '#ffde6633');
  light.addColorStop(0.57, '#27182733');
  light.addColorStop(1, '#120c15fa');
  brush.fillStyle = light;
  brush.fillRect(0, 0, 512, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  paintings.set(view, texture);
  return texture;
}

export function doorway(group: THREE.Group, art: Storybook, view: View, depth: number): void {
  const outline = new THREE.Shape();
  outline.moveTo(-1.15, -0.24);
  outline.lineTo(-1.15, 1);
  outline.absarc(0, 1, 1.15, Math.PI, 0, true);
  outline.lineTo(1.15, -0.24);
  const geometry = new THREE.ShapeGeometry(outline, 24);
  const uv = geometry.attributes.uv;
  for (let index = 0; index < uv.count; index++) uv.setXY(index, 0.5 + uv.getX(index) / 2.3, (uv.getY(index) + 0.24) / 2.39);
  const portal = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map: vista(view), fog: false, toneMapped: false }));
  portal.position.z = depth;
  group.add(portal);
  const wood = view === 'tree';
  const tint = view === 'falls' ? '#75f6ff' : '#ffb242';
  for (let index = -8; index <= 8; index++) {
    const angle = index * Math.PI / 17;
    const x = Math.sin(angle);
    const y = Math.cos(angle);
    art.add(wood ? 'post' : 'plank', wood ? '#794125' : index % 2 ? '#928578' : '#b39e84',
      x * 1.25, 1 + y * 1.25, depth + 0.02, wood ? 0.22 : 0.234, wood ? 0.44 : 0.47, 0.49, wood ? Math.PI / 2 - angle : -angle);
    art.add('flame', tint, x * 1.02, 1 + y * 1.02, depth + 0.18, 0.027, 0.027, 0.027);
  }
  for (const side of [-1, 1]) {
    art.add('plank', '#53321d', side * 1.24, 0.43, depth + 0.035, 0.36, 1.48, 0.46);
    for (let row = 0; row < 4; row++) {
      art.add('plank', row % 2 ? '#796654' : '#9e8464', side * 1.26, row * 0.31, depth + 0.03, 0.47, 0.3, 0.5);
    }
    art.lantern(side * 1.36, 1.22, depth + 0.35, 0.69, tint);
    art.fern(side * 1.6, 0.01, depth + 0.43, 1.18);
  }
  if (view === 'garden') {
    art.add('plank', '#60331e', 0, 2.55, depth + 0.2, 1.32, 1.03, 0.18, Math.PI / 4);
    art.add('plank', '#ffe398', 0, 2.48, depth + 0.31, 0.57, 0.39, 0.06);
    art.add('plank', '#62351e', 0, 2.42, depth + 0.36, 0.17, 0.26, 0.045);
    for (const side of [-1, 1]) art.add('plank', '#ffe398', side * 0.167, 2.78, depth + 0.31, 0.52, 0.1, 0.065, -side * 0.69);
  }
}