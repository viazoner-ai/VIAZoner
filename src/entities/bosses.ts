// Боссы: 6 уникальных механик
import * as THREE from 'three';
import { BOSSES, type MagicType, type AttackKind } from '../game/types';
import { buildBossMesh } from '../assets/procedural/models';
import type { Enemy } from './Enemy';

export function spawnBoss(scene: THREE.Scene, bossId: string, pos: THREE.Vector3): Enemy {
  const def = BOSSES[bossId];
  if (!def) throw new Error('Unknown boss ' + bossId);
  const mesh = buildBossMesh(bossId);
  mesh.position.copy(pos);
  scene.add(mesh);
  const base: any = {
    id: 'boss-' + bossId,
    def: {
      id: bossId, name: def.name, hp: def.hp, damage: 15, speed: 2.5, range: 2.5,
      color: 0x000000, levels: [def.level],
      attack: (bossId === 'Maulotaur' ? 'slam' : bossId === 'DeathWyvern' ? 'bite'
        : bossId === 'Korax' ? 'swing' : 'cast') as AttackKind,
    },
    mesh, pos: pos.clone(),
    hp: def.hp, maxHp: def.hp,
    state: 'idle' as const,
    attackCd: 0, stunTime: 0, dot: 0, dotTime: 0, freezeTime: 0,
    home: pos.clone(), wanderT: 0, bobT: 0,
    isBoss: true, bossId,
    phase: 1, summonT: 0, teleportT: 3, flyAngle: 0, landed: false, wingHits: 0, chestHits: 0, wavesLeft: 0,
  };
  if (bossId === 'Heresiarch') { base.shield = 1; base.shieldHits = 0; }
  if (bossId === 'TriadMage') { base.shield = 1; }
  return base as Enemy;
}

export interface BossAction {
  kind: 'melee' | 'shoot' | 'charge' | 'meteor' | 'summon' | 'teleport' | 'breath' | 'fan' | 'wave';
  dmg?: number;
  type?: MagicType;
  count?: number;
  pos?: THREE.Vector3;
}

export function updateBoss(
  e: Enemy,
  playerPos: THREE.Vector3,
  dt: number,
  enemiesAlive: number,
  onAction: (a: BossAction, e: Enemy) => void
) {
  if (e.state === 'dead') return;
  const bossId = e.bossId || '';
  const dist = e.pos.distanceTo(playerPos);
  e.attackCd -= dt;
  e.bobT += dt;
  e.summonT = (e.summonT || 0) - dt;
  e.teleportT = (e.teleportT || 0) - dt;

  // --- Маулотавр: рывок с огненным следом ---
  if (bossId === 'Maulotaur') {
    if (dist > 3 && e.attackCd <= 0) {
      onAction({ kind: 'charge', dmg: 20, type: 'fire' }, e);
      e.attackCd = 3;
    } else if (dist <= 2.5 && e.attackCd <= 0) {
      onAction({ kind: 'melee', dmg: 15, type: 'physical' }, e);
      e.attackCd = 1.2;
    } else if (dist > 2.5) {
      moveToward(e, playerPos, 3.2 * dt);
    }
  }
  // --- Виверна: полёт по кругу ---
  else if (bossId === 'DeathWyvern') {
    if (!e.landed) {
      e.flyAngle = (e.flyAngle || 0) + dt * 0.6;
      const r = 12;
      e.pos.x = e.home.x + Math.cos(e.flyAngle) * r;
      e.pos.z = e.home.z + Math.sin(e.flyAngle) * r;
      e.pos.y = 6 + Math.sin(e.bobT) * 0.5;
      e.mesh.rotation.y = -e.flyAngle;
      if (e.attackCd <= 0) {
        // бомбардировка
        onAction({ kind: 'meteor', dmg: 12, type: 'fire' }, e);
        e.attackCd = 2.5;
      }
      // приземление после 3 попаданий в крылья
      if ((e.wingHits || 0) >= 3) { e.landed = true; e.pos.y = 0; }
    } else {
      if (dist > 2.5) moveToward(e, playerPos, 2.8 * dt);
      if (e.attackCd <= 0) {
        onAction({ kind: 'breath', dmg: 15, type: 'fire' }, e);
        e.attackCd = 2;
      }
    }
  }
  // --- Железный лич ---
  else if (bossId === 'IronLich') {
    if (e.summonT <= 0) { onAction({ kind: 'summon' }, e); e.summonT = 10; }
    if (e.teleportT <= 0) { onAction({ kind: 'teleport' }, e); e.teleportT = 5; }
    if (dist > 8 && e.attackCd <= 0) { onAction({ kind: 'shoot', dmg: 15, type: 'dark' }, e); e.attackCd = 1.5; }
    else if (dist <= 8 && dist > 2) moveToward(e, playerPos, 2.2 * dt);
    else if (dist <= 2 && e.attackCd <= 0) { onAction({ kind: 'melee', dmg: 12, type: 'dark' }, e); e.attackCd = 1.2; }
  }
  // --- Хересиарх ---
  else if (bossId === 'Heresiarch') {
    if (e.teleportT <= 0) { onAction({ kind: 'teleport' }, e); e.teleportT = 6; }
    if (e.summonT <= 0) { onAction({ kind: 'summon' }, e); e.summonT = 14; }
    if (e.attackCd <= 0) { onAction({ kind: 'meteor', dmg: 20, type: 'fire' }, e); e.attackCd = 2.2; }
    if (dist > 3) moveToward(e, playerPos, 2.0 * dt);
  }
  // --- Триада: по одному ---
  else if (bossId === 'TriadMage') {
    const role = e.triadRole || 'Zedek';
    if (role === 'Traductus') {
      // лечение: если жив Зедек, лечится
      if (enemiesAlive > 0) e.hp = Math.min(e.maxHp, e.hp + 10 * dt);
      if (e.attackCd <= 0) { onAction({ kind: 'shoot', dmg: 18, type: 'lightning' }, e); e.attackCd = 1.8; }
    } else if (role === 'Zedek') {
      if (dist > 2.5) moveToward(e, playerPos, 4.0 * dt);
      else if (e.attackCd <= 0) { onAction({ kind: 'melee', dmg: 25, type: 'physical' }, e); e.attackCd = 1.1; }
      if (e.attackCd <= 0 && dist > 5) { onAction({ kind: 'shoot', dmg: 15, type: 'physical' }, e); e.attackCd = 2.5; }
    } else {
      if (e.teleportT <= 0) { onAction({ kind: 'teleport' }, e); e.teleportT = 7; }
      if (e.attackCd <= 0) { onAction({ kind: 'shoot', dmg: 20, type: 'fire' }, e); e.attackCd = 1.6; }
    }
    if (dist > 4 && role !== 'Zedek') moveToward(e, playerPos, 2.4 * dt);
  }
  // --- Коракс: 3 фазы ---
  else if (bossId === 'Korax') {
    const hpFrac = e.hp / e.maxHp;
    const newPhase = hpFrac > 0.5 ? 1 : hpFrac > 0.25 ? 2 : 3;
    if (newPhase !== e.phase) {
      e.phase = newPhase;
      if (newPhase === 2) { e.wavesLeft = 2; onAction({ kind: 'wave' }, e); }
      if (newPhase === 3) { e.teleportT = 1; }
    }
    if (e.phase === 1) {
      if (e.attackCd <= 0) { onAction({ kind: 'fan', dmg: 10, type: 'dark', count: 6 }, e); e.attackCd = 2.5; }
      if (dist > 4) moveToward(e, playerPos, 2.0 * dt);
    } else if (e.phase === 2) {
      if (enemiesAlive === 0 && (e.wavesLeft || 0) > 0) {
        e.wavesLeft = (e.wavesLeft || 0) - 1;
        onAction({ kind: 'wave' }, e);
      }
      if (enemiesAlive === 0 && (e.wavesLeft || 0) <= 0) {
        if (e.attackCd <= 0) { onAction({ kind: 'shoot', dmg: 15, type: 'dark' }, e); e.attackCd = 1.5; }
      }
    } else {
      if (e.teleportT <= 0) { onAction({ kind: 'teleport' }, e); e.teleportT = 3; }
      if (e.attackCd <= 0) {
        const types: MagicType[] = ['fire', 'ice', 'acid', 'dark'];
        onAction({ kind: 'shoot', dmg: 14, type: types[Math.floor(Math.random() * types.length)] }, e);
        e.attackCd = 1.2;
      }
    }
  }

  e.mesh.position.copy(e.pos);
}

function moveToward(e: Enemy, target: THREE.Vector3, step: number) {
  const dir = target.clone().sub(e.pos); dir.y = 0;
  if (dir.lengthSq() < 0.01) return;
  dir.normalize();
  e.pos.addScaledVector(dir, step);
  e.mesh.rotation.y = Math.atan2(dir.x, dir.z);
}
