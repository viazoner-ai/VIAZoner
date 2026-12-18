// Rapier-обёртка: мир, статика, игрок
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';

export class Physics {
  world: RAPIER.World | null = null;
  playerBody: RAPIER.RigidBody | null = null;
  ready = false;

  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 });
    this.world.timestep = 1 / 60;
    this.ready = true;
  }

  /** Полный сброс мира: статические тела уровней не должны накапливаться между уровнями. */
  reset() {
    if (this.world) { try { this.world.free(); } catch { /* ignore */ } }
    this.world = new RAPIER.World({ x: 0, y: -22, z: 0 });
    this.world.timestep = 1 / 60;
    this.playerBody = null;
    this.ready = true;
  }

  addStaticBox(center: THREE.Vector3, half: THREE.Vector3, euler?: THREE.Euler) {
    if (!this.world) return null;
    const desc = RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z);
    if (euler) {
      const q = new THREE.Quaternion().setFromEuler(euler);
      desc.setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
    const body = this.world.createRigidBody(desc);
    const col = this.world.createCollider(RAPIER.ColliderDesc.cuboid(half.x, half.y, half.z), body);
    col.setFriction(0.8);
    return body;
  }

  addStaticCylinder(center: THREE.Vector3, radius: number, halfHeight: number) {
    if (!this.world) return null;
    const body = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(center.x, center.y, center.z));
    this.world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius), body);
    return body;
  }

  createPlayer(pos: THREE.Vector3) {
    if (!this.world) return null;
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(pos.x, pos.y, pos.z)
    );
    const col = this.world.createCollider(RAPIER.ColliderDesc.capsule(0.7, 0.35), body);
    col.setFriction(0.2);
    col.setRestitution(0);
    this.playerBody = body;
    return body;
  }

  setPlayerPos(pos: THREE.Vector3) {
    if (!this.playerBody) return;
    this.playerBody.setNextKinematicTranslation({ x: pos.x, y: pos.y, z: pos.z });
  }

  step() {
    if (this.world) this.world.step();
  }

  dispose() {
    if (this.world) this.world.free();
    this.world = null;
    this.playerBody = null;
    this.ready = false;
  }
}
