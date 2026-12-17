import * as THREE from 'three';
import { buildPickupMesh } from '../assets/procedural/models';

export interface Pickup {
  mesh: THREE.Group;
  kind: 'page' | 'potion' | 'health' | 'mana' | 'find';
  data?: any;
  taken: boolean;
}

export function spawnPickup(scene: THREE.Scene, kind: Pickup['kind'], pos: THREE.Vector3, data?: any): Pickup {
  const mesh = buildPickupMesh(kind);
  mesh.position.copy(pos);
  scene.add(mesh);
  return { mesh, kind, data, taken: false };
}
