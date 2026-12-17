import * as THREE from 'three';
import type { PuzzleType, MagicType } from '../game/types';
import { buildLeverMesh, buildCrystalMesh, buildTotemMesh } from '../assets/procedural/models';

export interface LeverEntity {
  id: string;
  type: PuzzleType;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  activated: boolean;
  // B: порядок
  order?: number;
  // F: нужный тип магии
  magic?: MagicType;
  // C: дверь, которую открывает
  doorId?: string;
  // G: тотем/колокол
  hp?: number;
}

export function spawnLever(scene: THREE.Scene, id: string, type: PuzzleType, pos: THREE.Vector3, opts: Partial<LeverEntity> = {}): LeverEntity {
  let mesh: THREE.Group;
  if (type === 'F') mesh = buildCrystalMesh(opts.magic || 'fire');
  else if (type === 'G') mesh = buildTotemMesh();
  else mesh = buildLeverMesh();
  mesh.position.copy(pos);
  scene.add(mesh);
  return { id, type, mesh, pos: pos.clone(), activated: false, hp: type === 'G' ? 30 : undefined, ...opts };
}

export interface DoorEntity {
  id: string;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  open: boolean;
  size: THREE.Vector3;
}

export function spawnDoor(scene: THREE.Scene, id: string, pos: THREE.Vector3, size: THREE.Vector3, color = 0x5c4033): DoorEntity {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, size.y, size.z),
    new THREE.MeshStandardMaterial({ color, roughness: 0.9 })
  );
  mesh.position.copy(pos);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return { id, mesh, pos: pos.clone(), open: false, size };
}

export interface PlateEntity {
  id: string;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  pressed: boolean;
  doorId?: string;
}

export function spawnPlate(scene: THREE.Scene, id: string, pos: THREE.Vector3, doorId?: string): PlateEntity {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 0.1, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x8b8b8b, roughness: 0.7 })
  );
  mesh.position.copy(pos);
  mesh.position.y += 0.05;
  scene.add(mesh);
  return { id, mesh, pos: pos.clone(), pressed: false, doorId };
}

export interface BreakWall {
  id: string;
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  hp: number;
  broken: boolean;
}

export function spawnBreakWall(scene: THREE.Scene, id: string, pos: THREE.Vector3, size: THREE.Vector3): BreakWall {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(size.x, size.y, size.z),
    new THREE.MeshStandardMaterial({ color: 0x9a8a7a, roughness: 1 })
  );
  mesh.position.copy(pos);
  mesh.castShadow = true; mesh.receiveShadow = true;
  scene.add(mesh);
  return { id, mesh, pos: pos.clone(), hp: 40, broken: false };
}
