import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { surface } from './Surfaces';
import { terrainHeight } from '../core/utils';

export interface DoghouseCollider {
  x: number;
  z: number;
  r: number;
}

const HOUSE_X = -6.4;
const HOUSE_Z = -3.8;
const FRONT_DIRECTION = new THREE.Vector3(0.81, 0, -0.58).normalize();

/** A path-side home for choosing and customizing the player dog. */
export class Doghouse {
  group = new THREE.Group();
  collider: DoghouseCollider = { x: HOUSE_X, z: HOUSE_Z, r: 1.5 };
  doorPosition: THREE.Vector3;
  previewPosition: THREE.Vector3;

  constructor() {
    const timber = surface('siding', '#e5995c');
    const timberDark = surface('wood', '#81482e');
    const roof = surface('wood', '#39544b');
    const cream = surface('wood', '#fff0cd');
    const brass = new THREE.MeshStandardMaterial({ color: '#ecad4b', roughness: 0.34, metalness: 0.36 });
    const boards = new Map<THREE.Material, THREE.Mesh[]>();
    const glass = new THREE.MeshStandardMaterial({ color: '#38565e', roughness: 0.16, metalness: 0.24 });
    const porch = surface('wood', '#b57544');
    const board = (width: number, height: number, depth: number, material: THREE.Material, x: number, y: number, z: number) => {
      const mesh = new THREE.Mesh(new RoundedBoxGeometry(width, height, depth, 1, 0.018), material);
      mesh.position.set(x, y, z);
      if (!boards.has(material)) boards.set(material, []);
      boards.get(material)!.push(mesh);
      return mesh;
    };
    board(2.68, 0.58, 2.6, timberDark, 0, -0.175, 0.22);
    for (let plank = 0; plank < 12; plank++) {
      board(2.65, 0.06, 0.207, plank % 3 ? porch : timberDark, 0, 0.14, -0.96 + plank * 0.216);
    }
    const wall = (front: boolean) => {
      const outline = new THREE.Shape();
      outline.moveTo(-1.19, 0.17);
      if (front) {
        outline.lineTo(-0.61, 0.17);
        outline.lineTo(-0.61, 1.06);
        outline.absarc(0, 1.06, 0.61, Math.PI, 0, true);
        outline.lineTo(0.61, 0.17);
      }
      outline.lineTo(1.19, 0.17);
      outline.lineTo(1.19, 1.76);
      outline.lineTo(0, 2.51);
      outline.lineTo(-1.19, 1.76);
      const panel = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.105, bevelEnabled: false }), timber);
      const uv = panel.geometry.attributes.uv;
      for (let index = 0; index < uv.count; index++) uv.setXY(index, uv.getX(index) / 2.38, (uv.getY(index) - 0.16) / 1.6);
      panel.position.z = front ? 0.88 : -1.01;
      this.group.add(panel);
    };
    wall(true);
    wall(false);
    const tiles = new THREE.InstancedMesh(new RoundedBoxGeometry(0.34, 0.066, 0.36, 1, 0.024), surface('stone', '#ffffff'), 112);
    const tile = new THREE.Object3D();
    let count = 0;

    for (const side of [-1, 1]) {
      board(0.12, 1.6, 1.82, timber, side * 1.13, 0.96, 0);
      board(0.16, 1.62, 0.17, cream, side * 1.14, 0.96, -0.96);
      board(0.15, 0.12, 1.86, timberDark, side * 1.14, 0.23, 0);
      board(0.055, 0.62, 0.81, glass, side * 1.2, 1.01, -0.07);
      for (const axis of [-1, 0, 1]) {
        const trim = axis ? 0.075 : 0.038;
        board(0.083, trim, 0.93, cream, side * 1.24, 1.01 + axis * 0.32, -0.07);
        board(0.084, 0.65, trim, cream, side * 1.24, 1.01, -0.07 + axis * 0.42);
      }
      board(0.24, 0.07, 1.04, timberDark, side * 1.26, 0.63, -0.07);
      board(0.16, 1.62, 0.17, cream, side * 1.14, 0.96, 0.94);
      board(1.74, 0.12, 2.56, roof, side * 0.72, 2.09, 0).rotation.z = -side * 0.562;
      board(1.8, 0.16, 0.12, cream, side * 0.73, 2.09, 1.32).rotation.z = -side * 0.562;
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 8; col++) {
          tile.position.set(side * (0.13 + row * 0.208), 2.595 - row * 0.131, (col - 3.5) * 0.334 + (row % 2) * 0.035);
          tile.rotation.z = -side * 0.48;
          tile.updateMatrix();
          tiles.setMatrixAt(count, tile.matrix);
          tiles.setColorAt(count++, new THREE.Color(['#4a8175', '#548d78', '#659786', '#537d72'][(col * 3 + row * row) % 4]));
        }
      }
    }
    this.group.add(tiles);
    board(0.19, 0.14, 2.83, roof, 0, 2.68, 0);
    const bed = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), surface('fabric', '#e07d5c'));
    bed.scale.set(0.84, 0.155, 0.62);
    bed.position.set(0, 0.245, 0.18);
    this.group.add(bed);
    const bolster = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.135, 12, 44), surface('fabric', '#bd4b38'));
    bolster.rotation.x = Math.PI / 2;
    bolster.scale.y = 0.8;
    bolster.position.set(0, 0.327, 0.18);
    const piping = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.013, 6, 44), surface('fabric', '#ffe2b7'));
    piping.position.z = -0.132;
    bolster.add(piping);
    this.group.add(bolster);
    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.078, 12, 40, Math.PI), cream);
    arch.position.set(0, 1.06, 1.01);
    this.group.add(arch);
    for (const side of [-1, 1]) {
      board(0.156, 0.91, 0.156, cream, side * 0.66, 0.615, 1.01);
    }

    const sign = new THREE.Mesh(new THREE.CylinderGeometry(0.226, 0.226, 0.075, 32), cream);
    sign.rotation.x = Math.PI / 2;
    sign.position.set(0, 2.01, 1.01);
    this.group.add(sign);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), brass);
    pad.scale.set(1, 0.85, 0.25);
    pad.position.set(0, 1.96, 1.058);
    this.group.add(pad);
    for (let index = 0; index < 3; index++) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), brass);
      toe.scale.z = 0.25;
      toe.position.set((index - 1) * 0.099, 2.1 - Math.abs(index - 1) * 0.032, 1.058);
      this.group.add(toe);
    }

    const bowl = new THREE.Mesh(new THREE.LatheGeometry([
      new THREE.Vector2(0.25, 0), new THREE.Vector2(0.22, 0.14), new THREE.Vector2(0.21, 0.16),
      new THREE.Vector2(0.19, 0.16), new THREE.Vector2(0.15, 0.045), new THREE.Vector2(0, 0.045),
    ], 32), brass);
    bowl.position.set(-1.02, 0.17, 1.29);
    const drink = new THREE.Mesh(new THREE.CircleGeometry(0.18, 32), new THREE.MeshStandardMaterial({ color: '#89ccdb', roughness: 0.14 }));
    drink.rotation.x = -Math.PI / 2;
    drink.position.y = 0.125;
    bowl.add(drink);
    bowl.castShadow = true;
    this.group.add(bowl);

    const fasteners = new THREE.InstancedMesh(new THREE.SphereGeometry(0.021, 10, 6), brass, 16);
    for (let index = 0; index < 16; index++) {
      const side = index % 2 ? 1 : -1;
      const outer = index < 8;
      fasteners.setMatrixAt(index, new THREE.Matrix4().makeTranslation(side * (outer ? 1.14 : 0.66),
        0.28 + Math.floor(index % 8 / 2) * (outer ? 0.45 : 0.23), outer ? 1.025 : 1.087));
    }
    this.group.add(fasteners);
    for (const [material, parts] of boards) {
      const pieces = parts.map(part => {
        part.updateMatrix();
        return part.geometry.applyMatrix4(part.matrix);
      });
      this.group.add(new THREE.Mesh(mergeGeometries(pieces), material));
    }

    const heading = Math.atan2(FRONT_DIRECTION.x, FRONT_DIRECTION.z);
    this.group.position.set(HOUSE_X, terrainHeight(HOUSE_X, HOUSE_Z), HOUSE_Z);
    this.group.rotation.y = heading;
    this.group.traverse((object) => {
      if (object instanceof THREE.Mesh) object.castShadow = object.receiveShadow = true;
    });
    this.group.updateMatrixWorld(true);

    this.doorPosition = this.group.localToWorld(new THREE.Vector3(0, 0, 1.45));
    this.doorPosition.y = terrainHeight(this.doorPosition.x, this.doorPosition.z);
    this.previewPosition = this.group.localToWorld(new THREE.Vector3(0, 0, 2.25));
    this.previewPosition.y = terrainHeight(this.previewPosition.x, this.previewPosition.z);
  }

  reserves(x: number, z: number): boolean {
    return Math.hypot(x - HOUSE_X, z - HOUSE_Z) < 3.25;
  }
}