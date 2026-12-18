import * as THREE from 'three';
import type { MagicType } from '../game/types';
import { magicColor } from '../game/types';

export interface Projectile {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  damage: number;
  type: MagicType;
  owner: 'player' | 'enemy';
  life: number;
  aoe?: number;
  dot?: number;
  dotTime?: number;
  freeze?: number;
  chain?: number;
  hitWeakPoint?: boolean;
}

export function spawnProjectile(
  scene: THREE.Scene,
  origin: THREE.Vector3,
  dir: THREE.Vector3,
  speed: number,
  damage: number,
  type: MagicType,
  owner: 'player' | 'enemy',
  opts: Partial<Projectile> = {}
): Projectile {
  const geo = new THREE.SphereGeometry(0.12, 8, 6);
  const mat = new THREE.MeshBasicMaterial({ color: magicColor(type) });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(origin);
  scene.add(mesh);
  const light = new THREE.PointLight(magicColor(type), 0.8, 4);
  mesh.add(light);
  return {
    mesh,
    vel: dir.clone().normalize().multiplyScalar(speed),
    damage, type, owner,
    life: 4,
    ...opts,
  };
}
