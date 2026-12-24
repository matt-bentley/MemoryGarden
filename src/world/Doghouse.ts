import * as THREE from 'three';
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
    const timber = new THREE.MeshStandardMaterial({ color: '#a85f35', roughness: 0.94 });
    const timberDark = new THREE.MeshStandardMaterial({ color: '#6e3d29', roughness: 0.98 });
    const roof = new THREE.MeshStandardMaterial({ color: '#52683e', roughness: 1, flatShading: true });
    const cream = new THREE.MeshStandardMaterial({ color: '#ead8bd', roughness: 0.9 });
    const brass = new THREE.MeshStandardMaterial({ color: '#dca348', roughness: 0.56 });

    const floor = new THREE.Mesh(new THREE.BoxGeometry(2.65, 0.18, 2.15), timberDark);
    floor.position.y = 0.09;
    floor.castShadow = true;
    floor.receiveShadow = true;
    this.group.add(floor);

    const shell = new THREE.Mesh(new THREE.BoxGeometry(2.45, 1.7, 1.9), timber);
    shell.position.y = 1.02;
    shell.castShadow = true;
    shell.receiveShadow = true;
    this.group.add(shell);

    for (const side of [-1, 1]) {
      const roofHalf = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 2.55), roof);
      roofHalf.position.set(side * 0.67, 2.02, 0);
      roofHalf.rotation.z = side * -0.68;
      roofHalf.castShadow = true;
      this.group.add(roofHalf);
    }

    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 1.1), timberDark);
    door.position.set(0, 0.7, 0.956);
    this.group.add(door);

    const arch = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.075, 8, 20, Math.PI), cream);
    arch.position.set(0, 1.25, 0.99);
    arch.rotation.z = Math.PI;
    this.group.add(arch);
    for (const side of [-1, 1]) {
      const jamb = new THREE.Mesh(new THREE.BoxGeometry(0.15, 1.08, 0.12), cream);
      jamb.position.set(side * 0.46, 0.7, 0.99);
      jamb.castShadow = true;
      this.group.add(jamb);
    }

    const sign = new THREE.Mesh(new THREE.CircleGeometry(0.27, 18), cream);
    sign.position.set(0, 1.7, 1.006);
    this.group.add(sign);
    const pad = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), brass);
    pad.scale.set(1, 0.85, 0.25);
    pad.position.set(0, 1.68, 1.025);
    this.group.add(pad);
    for (let index = 0; index < 3; index++) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), brass);
      toe.scale.z = 0.25;
      toe.position.set((index - 1) * 0.095, 1.82 + Math.abs(index - 1) * -0.02, 1.03);
      this.group.add(toe);
    }

    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.25, 0.16, 18), brass);
    bowl.position.set(-1.05, 0.17, 1.28);
    bowl.castShadow = true;
    this.group.add(bowl);

    const heading = Math.atan2(FRONT_DIRECTION.x, FRONT_DIRECTION.z);
    this.group.position.set(HOUSE_X, terrainHeight(HOUSE_X, HOUSE_Z), HOUSE_Z);
    this.group.rotation.y = heading;
    this.group.traverse((object) => {
      if (object instanceof THREE.Mesh) object.castShadow = true;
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