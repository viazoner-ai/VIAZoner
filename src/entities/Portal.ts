import * as THREE from 'three';
import type { PortalState } from '../game/types';
import { buildPortalMesh } from '../assets/procedural/models';

export class Portal {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  state: PortalState = 'dormant';

  constructor(scene: THREE.Scene, pos: THREE.Vector3) {
    this.pos = pos.clone();
    this.mesh = buildPortalMesh('dormant');
    this.mesh.position.copy(pos);
    scene.add(this.mesh);
  }

  setState(s: PortalState) {
    this.state = s;
    const old = this.mesh;
    const parent = old.parent;
    if (parent) parent.remove(old);
    this.mesh = buildPortalMesh(s);
    this.mesh.position.copy(this.pos);
    if (parent) parent.add(this.mesh);
  }

  update(dt: number) {
    this.mesh.rotation.y += dt * 0.3;
  }
}
