// Враги: FSM (idle/patrol/chase/attack/stunned/dead) + 13 типов
import * as THREE from 'three';
import { BESTIARY, type EnemyDef, type MagicType } from '../game/types';
import { buildEnemyMesh, type Rig } from '../assets/procedural/models';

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
  /** фаза шага для анимации ног */
  walkPhase?: number;
  /** остаток анимации атаки (сек) и её длительность */
  attackT?: number;
  attackDur?: number;
  /** враг «взведён»: заметил героя и гонится, пока тот не убежит далеко */
  alerted?: boolean;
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

/** Скелет модели (суставы), если модель артикулированная. */
export function rigOf(e: Enemy): Rig | undefined {
  return (e.mesh.userData.rig as Rig | undefined) ?? undefined;
}

/**
 * Анимация врага: шаг ногами, взмахи руками, покачивание корпуса.
 * Модели смотрят в +Z, поэтому поворот mesh.rotation.y = atan2(dir.x, dir.z) корректен.
 */
export function animateEnemy(e: Enemy, dt: number) {
  const rig = rigOf(e);
  if (!rig) return;
  const walking = e.state === 'chase';
  const amp = walking ? 0.62 : 0.06;
  const phase = (e.walkPhase ?? 0) + dt * (walking ? 8 : 1.8);
  e.walkPhase = phase;
  const s = Math.sin(phase);

  if (rig.hipL && rig.hipR) {
    rig.hipL.rotation.x = s * amp;
    rig.hipR.rotation.x = -s * amp;
    if (rig.kneeL) rig.kneeL.rotation.x = Math.max(0, -s) * 0.75 * (walking ? 1 : 0.25);
    if (rig.kneeR) rig.kneeR.rotation.x = Math.max(0, s) * 0.75 * (walking ? 1 : 0.25);
  }
  // ---- атака: у каждого своя манера (замах / прыжок-укус / колдовство / удар)
  const atk = e.attackT ?? 0;
  if (atk > 0) {
    const dur = e.attackDur || 0.5;
    e.attackT = Math.max(0, atk - dt);
    const p = 1 - atk / dur; // 0 → 1
    applyAttackPose(e, rig, p, dt);
    return;
  }
  if (rig.hipBL && rig.hipBR) {
    rig.hipBL.rotation.x = -s * amp;
    rig.hipBR.rotation.x = s * amp;
    if (rig.kneeBL) rig.kneeBL.rotation.x = Math.max(0, s) * 0.55 * (walking ? 1 : 0.25);
    if (rig.kneeBR) rig.kneeBR.rotation.x = Math.max(0, -s) * 0.55 * (walking ? 1 : 0.25);
  }
  if (rig.armL && rig.armR) {
    rig.armL.rotation.x = -s * amp * 0.75;
    rig.armR.rotation.x = s * amp * 0.75;
    rig.armL.rotation.z = 0.08;
    rig.armR.rotation.z = -0.08;
  }
  if (rig.wings) {
    rig.wings.forEach((w, i) => { w.rotation.z = (i === 0 ? -1 : 1) * (0.2 + Math.sin(phase * 1.6) * 0.4); });
  }
  if (rig.tail) {
    rig.tail.forEach((t, i) => {
      t.rotation.y = Math.sin(phase * 0.8 - i * 0.7) * 0.22;
      t.rotation.x = Math.sin(phase * 0.5 - i) * 0.05;
    });
  }
  rig.body.position.y = Math.abs(s) * (walking ? 0.05 : 0.02);
  rig.body.rotation.z = s * (walking ? 0.035 : 0.01);
  if (rig.head) rig.head.rotation.y = Math.sin(phase * 0.35) * 0.09;
}

/**
 * Поза атаки. p — прогресс удара 0..1.
 * swing — замах рукой и удар, bite — прыжок с укусом, cast — руки вверх и колдовство,
 * slam — замах обеими руками и удар всем корпусом.
 */
function applyAttackPose(e: Enemy, rig: Rig, p: number, dt: number) {
  const kind = e.def.attack ?? (e.def.ranged ? 'cast' : 'swing');
  const up = Math.min(1, p / 0.4);                 // замах
  const strike = p < 0.4 ? 0 : Math.min(1, (p - 0.4) / 0.25); // удар
  const back = p > 0.75 ? (p - 0.75) / 0.25 : 0;   // возврат

  if (kind === 'cast') {
    // руки вверх, корпус откинут — «колдует»
    const w = Math.sin(Math.min(1, p / 0.85) * Math.PI);
    if (rig.armL) { rig.armL.rotation.x = -1.9 * w; rig.armL.rotation.z = 0.45 * w; }
    if (rig.armR) { rig.armR.rotation.x = -2.0 * w; rig.armR.rotation.z = -0.45 * w; }
    if (rig.elbowL) rig.elbowL.rotation.x = -0.5 * w;
    if (rig.elbowR) rig.elbowR.rotation.x = -0.5 * w;
    rig.body.rotation.x = -0.16 * w;
    if (rig.head) rig.head.rotation.x = -0.3 * w;
    rig.body.position.y = Math.abs(Math.sin((e.walkPhase ?? 0))) * 0.02 + 0.06 * w;
    return;
  }

  if (kind === 'bite') {
    // присел, прыгнул и кусает: корпус вперёд, пасть вниз, лапы поджаты
    const crouch = Math.sin(Math.min(1, p / 0.35) * Math.PI * 0.5);
    const leap = p > 0.25 && p < 0.8 ? Math.sin(((p - 0.25) / 0.55) * Math.PI) : 0;
    if (rig.hipL) rig.hipL.rotation.x = -0.5 * crouch + 0.9 * leap;
    if (rig.hipR) rig.hipR.rotation.x = -0.5 * crouch + 0.9 * leap;
    if (rig.kneeL) rig.kneeL.rotation.x = 0.7 * crouch + 0.5 * leap;
    if (rig.kneeR) rig.kneeR.rotation.x = 0.7 * crouch + 0.5 * leap;
    rig.body.rotation.x = 0.5 * leap;
    rig.body.position.y = 0.55 * leap;
    if (rig.head) { rig.head.rotation.x = 0.55 * leap; rig.head.rotation.y = 0; }
    if (rig.armL) rig.armL.rotation.x = -0.7 * leap;
    if (rig.armR) rig.armR.rotation.x = -0.7 * leap;
    return;
  }

  if (kind === 'slam') {
    // обе руки вверх, потом удар кулаками в землю + приседание
    if (rig.armL) rig.armL.rotation.x = -2.3 * up + 2.6 * strike;
    if (rig.armR) rig.armR.rotation.x = -2.3 * up + 2.6 * strike;
    rig.body.rotation.x = 0.3 * strike - 0.1 * up;
    rig.body.position.y = -0.12 * strike + 0.04 * up;
    if (rig.head) rig.head.rotation.x = 0.25 * strike;
    if (rig.hipL) rig.hipL.rotation.x = -0.35 * strike;
    if (rig.hipR) rig.hipR.rotation.x = -0.35 * strike;
    if (rig.kneeL) rig.kneeL.rotation.x = 0.6 * strike;
    if (rig.kneeR) rig.kneeR.rotation.x = 0.6 * strike;
    return;
  }

  // swing: замах правой рукой назад-вверх и хлёсткий удар вперёд
  const arm = -2.0 * up + 2.7 * strike - 0.4 * back;
  if (rig.armR) { rig.armR.rotation.x = arm; rig.armR.rotation.z = -0.5 * up; }
  if (rig.elbowR) rig.elbowR.rotation.x = 0.5 * up - 0.7 * strike;
  if (rig.armL) { rig.armL.rotation.x = 0.6 * strike; rig.armL.rotation.z = 0.25 * up; }
  rig.body.rotation.y = 0.35 * up - 0.5 * strike;
  rig.body.rotation.x = 0.12 * strike;
  if (rig.head) rig.head.rotation.y = -0.15 * up + 0.2 * strike;
  rig.body.position.y = Math.abs(Math.sin((e.walkPhase ?? 0))) * 0.02;
}

/** Падение тела: заваливается на бок, а не «сползает» в землю. */
export function animateDeath(e: Enemy, dt: number) {
  e.deadT = (e.deadT || 0) + dt;
  if (e.fallDir === undefined) e.fallDir = Math.random() < 0.5 ? -1 : 1;
  const k = Math.min(1, e.deadT / 0.6);
  const ease = 1 - Math.pow(1 - k, 3);
  const rig = rigOf(e);
  if (rig) {
    // падает вперёд/назад, ноги подгибаются, руки разлетаются
    rig.body.rotation.x = e.fallDir * 1.45 * ease;
    rig.body.rotation.z = e.fallDir * 0.14 * ease;
    rig.body.position.y = Math.sin(k * Math.PI) * 0.12 + (1 - ease) * 0.05;
    if (rig.hipL) rig.hipL.rotation.x = -0.7 * ease;
    if (rig.hipR) rig.hipR.rotation.x = -0.35 * ease;
    if (rig.kneeL) rig.kneeL.rotation.x = 0.8 * ease;
    if (rig.kneeR) rig.kneeR.rotation.x = 0.4 * ease;
    if (rig.hipBL) rig.hipBL.rotation.x = 0.5 * ease;
    if (rig.hipBR) rig.hipBR.rotation.x = 0.3 * ease;
    if (rig.kneeBL) rig.kneeBL.rotation.x = 0.6 * ease;
    if (rig.kneeBR) rig.kneeBR.rotation.x = 0.45 * ease;
    if (rig.armL) { rig.armL.rotation.z = 0.55 * ease; rig.armL.rotation.x = -0.4 * ease; }
    if (rig.armR) { rig.armR.rotation.z = -0.55 * ease; rig.armR.rotation.x = -0.25 * ease; }
    if (rig.head) rig.head.rotation.x = 0.35 * ease;
    if (rig.tail) rig.tail.forEach((t, i) => { t.rotation.y = Math.sin((e.deadT ?? 0) * 1.5 - i) * 0.1 * (1 - ease); });
    e.mesh.rotation.z = 0;
  } else {
    e.mesh.rotation.z = e.fallDir * (Math.PI / 2) * ease;
    e.mesh.rotation.x *= 1 - ease;
  }
  // уборка начинается только после того, как тело уже упало
  if (e.deadT > 2.6) e.mesh.position.y = Math.max(-0.9, e.mesh.position.y - dt * 0.4);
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
  const leash = 30;

  // Гистерезис: заметил — гонится, но стоит убежать дальше leash — теряет цель
  // и возвращается к месту обитания. Так от монстров реально уйти.
  if (dist < aggro) e.alerted = true;
  else if (dist > leash) e.alerted = false;

  if (e.alerted && dist < leash) {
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
      // анимация удара: замах/прыжок/колдовство начинается за мгновение до урона
      e.attackDur = e.def.attack === 'cast' ? 0.75 : e.def.attack === 'bite' ? 0.55 : 0.5;
      e.attackT = e.attackDur;
      if (e.def.ranged) onShoot(e);
      else onAttack(e, e.def.damage, 'physical');
      e.attackCd = e.def.ranged ? 1.6 : 1.0;
    }
  } else {
    // idle: возврат к месту обитания шагом, иначе блуждание
    const fromHome = e.pos.distanceTo(e.home);
    if (fromHome > 7) {
      const back = e.home.clone().sub(e.pos); back.y = 0; back.normalize();
      const bs = e.def.speed * 0.5 * dt;
      if (move) move(e, back, bs); else e.pos.addScaledVector(back, bs);
      e.mesh.rotation.y = Math.atan2(back.x, back.z);
    } else {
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
  }

  animateEnemy(e, dt);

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
