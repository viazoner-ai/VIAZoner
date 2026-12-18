// Враги: FSM (idle/patrol/chase/attack/stunned/dead) + 13 типов
import * as THREE from 'three';
import { BESTIARY, type EnemyDef, type MagicType } from '../game/types';
import { buildEnemyMesh } from '../assets/procedural/models';

export type EnemyState = 'idle' | 'chase' | 'attack' | 'stunned' | 'dead';

export interface Enemy {
  id: string;
  def: EnemyDef;
  mesh: THREE.Group;
  pos: THREE.Vector3;
  hp: number;
  maxHp: number;
  state: EnemyState;
  attackCd: number;
  stunTime: number;
  dot: number;
  dotTime: number;
  freezeTime: number;
  home: THREE.Vector3;
  wanderT: number;
  bobT: number;
  /** сколько враг уже упирается в препятствие (для «отхода») */
  stuckT?: number;
  /** время с момента смерти и сторона, на которую заваливается тело */
  deadT?: number;
  fallDir?: number;
  /** полоска здоровья над монстром (создаётся и обновляется в Game) */
  bar?: import('./HealthBar').HealthBar;
  isBoss?: boolean;
  bossId?: string;
  // босс-механики
  shield?: number;
  shieldHits?: number;
  phase?: number;
  summonT?: number;
  teleportT?: number;
  flyAngle?: number;
  landed?: boolean;
  wingHits?: number;
  chestHits?: number;
  wavesLeft?: number;
  triadRole?: string;
}

export function spawnEnemy(scene: THREE.Scene, enemyId: string, pos: THREE.Vector3, opts: Partial<Enemy> = {}): Enemy {
  const def = BESTIARY[enemyId];
  if (!def) throw new Error('Unknown enemy ' + enemyId);
  const mesh = buildEnemyMesh(enemyId, def.color, def.scale || 1);
  mesh.position.copy(pos);
  scene.add(mesh);
  return {
    id: Math.random().toString(36).slice(2, 9),
    def,
    mesh,
    pos: pos.clone(),
    hp: def.hp,
    maxHp: def.hp,
    state: 'idle',
    attackCd: 0,
    stunTime: 0,
    dot: 0, dotTime: 0, freezeTime: 0,
    home: pos.clone(),
    wanderT: Math.random() * 2,
    bobT: Math.random() * 10,
    ...opts,
  };
}

export function damageEnemy(e: Enemy, dmg: number, type: MagicType, isHeadshot = false): number {
  if (e.state === 'dead') return 0;
  let d = dmg;
  // слабость
  if (e.def.weakness === type) d *= 1.5;
  if (isHeadshot) d *= 1.8;
  // щит триады / Хересиарха
  if (e.shield && e.shield > 0) {
    if (e.bossId === 'Heresiarch') {
      e.shieldHits = (e.shieldHits || 0) + 1;
      if (e.shieldHits >= 3) { e.shield = 0; }
      d *= 0.2;
    } else {
      d *= 0.5; // триада -50%
    }
  }
  e.hp -= d;
  if (e.hp <= 0) { e.state = 'dead'; e.hp = 0; }
  return d;
}

/** Падение тела: заваливается на бок, а не «сползает» в землю. */
export function animateDeath(e: Enemy, dt: number) {
  e.deadT = (e.deadT || 0) + dt;
  if (e.fallDir === undefined) e.fallDir = Math.random() < 0.5 ? -1 : 1;
  const k = Math.min(1, e.deadT / 0.45);
  const ease = 1 - Math.pow(1 - k, 3);
  e.mesh.rotation.z = e.fallDir * (Math.PI / 2) * ease;
  e.mesh.rotation.x *= 1 - ease;
  // уборка начинается только после того, как тело уже упало
  if (e.deadT > 2.4) e.mesh.position.y = Math.max(-0.9, e.mesh.position.y - dt * 0.4);
}

export function updateEnemy(
  e: Enemy,
  playerPos: THREE.Vector3,
  dt: number,
  onAttack: (e: Enemy, dmg: number, type: MagicType) => void,
  onShoot: (e: Enemy) => void,
  /** Как именно перемещать врага (в игре — с обходом стен, иначе просто шаг). */
  move?: (e: Enemy, dir: THREE.Vector3, dist: number) => void
) {
  if (e.state === 'dead') {
    animateDeath(e, dt);
    return;
  }
  // DOT / заморозка
  if (e.dotTime > 0) { e.dotTime -= dt; e.hp -= e.dot * dt; if (e.hp <= 0) e.state = 'dead'; }
  if (e.freezeTime > 0) { e.freezeTime -= dt; e.mesh.position.copy(e.pos); return; }
  if (e.stunTime > 0) { e.stunTime -= dt; e.mesh.position.copy(e.pos); return; }

  e.attackCd -= dt;
  e.bobT += dt;
  const dist = e.pos.distanceTo(playerPos);
  const aggro = 22;

  if (dist < aggro) {
    e.state = e.def.ranged && dist > e.def.range * 0.7 ? 'chase' : dist <= e.def.range ? 'attack' : 'chase';
  } else {
    e.state = 'idle';
  }

  if (e.state === 'chase') {
    const dir = playerPos.clone().sub(e.pos); dir.y = 0; dir.normalize();
    const sp = e.def.speed * dt;
    if (move) move(e, dir, sp); else e.pos.addScaledVector(dir, sp);
    e.mesh.rotation.y = Math.atan2(dir.x, dir.z);
  } else if (e.state === 'attack') {
    const dir = playerPos.clone().sub(e.pos); dir.y = 0;
    if (dir.lengthSq() > 0.01) e.mesh.rotation.y = Math.atan2(dir.x, dir.z);
    if (e.attackCd <= 0) {
      if (e.def.ranged) onShoot(e);
      else onAttack(e, e.def.damage, 'physical');
      e.attackCd = e.def.ranged ? 1.6 : 1.0;
    }
  } else {
    // idle: блуждание
    e.wanderT -= dt;
    if (e.wanderT <= 0) {
      e.wanderT = 2 + Math.random() * 2;
      const a = Math.random() * Math.PI * 2;
      e.pos.x += Math.cos(a) * 1.5;
      e.pos.z += Math.sin(a) * 1.5;
      e.pos.x = THREE.MathUtils.clamp(e.pos.x, e.home.x - 6, e.home.x + 6);
      e.pos.z = THREE.MathUtils.clamp(e.pos.z, e.home.z - 6, e.home.z + 6);
    }
  }

  // полёт: зависание
  if (e.def.flying) {
    e.pos.y = 1.8 + Math.sin(e.bobT * 2) * 0.3;
  } else {
    e.pos.y = 0;
  }
  e.mesh.position.copy(e.pos);
  // анимация покачивания
  e.mesh.rotation.z = Math.sin(e.bobT * 3) * 0.05;
}
