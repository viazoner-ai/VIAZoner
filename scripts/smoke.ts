// Headless smoke-тест: процедурные модели, враги, боссы, физика, оружие.
// WebGL не требуется (геометрия Three.js считается на CPU), поэтому тест идёт в Node.
import * as THREE from 'three';
import { BESTIARY, BOSSES, WEAPONS, defaultStats, WEAPON_ORDER } from '../src/game/types';
import { buildEnemyMesh, buildBossMesh, buildWeaponViewModel, buildPortalMesh, buildLeverMesh, buildCrystalMesh, buildTotemMesh, buildPickupMesh } from '../src/assets/procedural/models';
import { spawnEnemy, updateEnemy } from '../src/entities/Enemy';
import { spawnBoss, updateBoss } from '../src/entities/bosses';
import { spawnLever, spawnDoor, spawnPlate, spawnBreakWall } from '../src/entities/Lever';
import { Portal } from '../src/entities/Portal';
import { spawnProjectile } from '../src/entities/Projectile';
import { spawnPickup } from '../src/entities/Pickup';
import { Physics } from '../src/game/Physics';
import { applyFind, checkAchievements, getStageDef } from '../src/weapons/Weapons';
import { LEVELS } from '../src/levels/levels';

let fails = 0;
const ok = (m: string) => console.log('  ✓ ' + m);
const bad = (m: string) => { console.log('  ✗ ' + m); fails++; };
const tryIt = (m: string, fn: () => void) => { try { fn(); ok(m); } catch (e: any) { bad(`${m}: ${e?.message || e}`); } };

const scene = new THREE.Scene();

// 1. модели всех врагов
for (const id of Object.keys(BESTIARY)) {
  tryIt(`модель врага ${id}`, () => { const g = buildEnemyMesh(id); if (!g) throw new Error('нет меша'); scene.add(g); });
}
// 2. модели всех боссов
for (const id of Object.keys(BOSSES)) {
  tryIt(`модель босса ${id}`, () => { const g = buildBossMesh(id); if (!g) throw new Error('нет меша'); scene.add(g); });
}
// 3. оружие от 1-го лица на всех стадиях
for (const id of WEAPON_ORDER) {
  for (let st = 1; st <= 4; st++) {
    const stats = defaultStats(); stats.weapons[id] = st;
    tryIt(`viewmodel ${id} ст.${st}`, () => { const g = buildWeaponViewModel(id, st); if (!g) throw new Error('нет меша'); });
  }
}
// 4. окружение
tryIt('портал (все состояния)', () => { for (const s of ['dormant', 'lit', 'open'] as const) buildPortalMesh(s); });
tryIt('рычаг/кристалл/тотем/пикапы', () => {
  buildLeverMesh(); buildCrystalMesh('fire'); buildCrystalMesh('ice'); buildTotemMesh();
  for (const k of ['page', 'potion', 'health', 'mana', 'find'] as const) buildPickupMesh(k);
});
tryIt('Portal/двери/плиты/стены/снаряды', () => {
  const p = new Portal(scene, new THREE.Vector3(0, 0, 0)); p.setState('lit'); p.update(0.016);
  spawnDoor(scene, 'd', new THREE.Vector3(0, 1.5, 0), new THREE.Vector3(2, 3, 0.4));
  spawnPlate(scene, 'p', new THREE.Vector3(0, 0, 0), 'd');
  spawnBreakWall(scene, 'w', new THREE.Vector3(0, 1, 0), new THREE.Vector3(1, 2, 1));
  spawnProjectile(scene, new THREE.Vector3(), new THREE.Vector3(0, 0, -1), 20, 10, 'fire', 'player', { aoe: 2, dot: 5, dotTime: 3 });
});

// 5. FSM врагов: 200 кадров с игроком рядом
tryIt('FSM всех врагов (200 кадров)', () => {
  const player = new THREE.Vector3(0, 1.6, 0);
  for (const id of Object.keys(BESTIARY)) {
    const e = spawnEnemy(scene, id, new THREE.Vector3(2, 0, 0));
    let shots = 0, hits = 0;
    for (let i = 0; i < 200; i++) {
      updateEnemy(e, player, 0.016, () => { hits++; }, () => { shots++; });
      if (!Number.isFinite(e.pos.x) || !Number.isFinite(e.pos.y)) throw new Error(`${id}: NaN в позиции`);
    }
    if (e.state === 'chase' || e.state === 'attack' || hits > 0 || shots > 0) continue;
    throw new Error(`${id}: FSM не реагирует на игрока (state=${e.state})`);
  }
});

// 6. боссы: все механики за 600 кадров
for (const id of Object.keys(BOSSES)) {
  tryIt(`механика босса ${id}`, () => {
    const e = spawnBoss(scene, id, new THREE.Vector3(0, 0, 4));
    const actions: string[] = [];
    for (let i = 0; i < 600; i++) {
      updateBoss(e, new THREE.Vector3(0, 1.6, 0), 0.016, 2, (a) => actions.push(a.kind));
      if (!Number.isFinite(e.pos.x) || !Number.isFinite(e.hp)) throw new Error('NaN в состоянии босса');
    }
    if (actions.length === 0) throw new Error('босс не совершил ни одного действия');
    console.log(`      действия: ${[...new Set(actions)].join(', ')}`);
  });
}

// 7. оружие: находки и достижения
tryIt('прогрессия оружия', () => {
  const s = defaultStats();
  applyFind(s, 'crossbow');
  if (s.weapons.crossbow !== 1) throw new Error('арбалет не выдан находкой');
  applyFind(s, 'magazine');
  if (s.weapons.crossbow !== 2) throw new Error('многозарядный арбалет не применён');
  applyFind(s, 'magic-crystal');
  if (s.weapons.slingshot !== 2) throw new Error('рогатка: магические заряды не применены');
  applyFind(s, 'ice-sphere');
  if (s.weapons.icesphere !== 2) throw new Error('сфера льда не выдана');
  applyFind(s, 'firebook');
  if (s.weapons.firebook !== 3) throw new Error('книга огня не выдана');
  applyFind(s, 'lightning-rod');
  if (s.weapons.staff !== 2) throw new Error('жезл искр не выдан');
  applyFind(s, 'ether' + 'eal-crystal');
  s.counters.staffKills = 30;
  checkAchievements(s);
  if (s.weapons.staff !== 3) throw new Error('посох ст.3 не открылся по достижению');
  for (const id of WEAPON_ORDER) if (s.weapons[id] > 0 && !getStageDef(s, id)) throw new Error(`${id}: нет стадии`);
});

// 8. Rapier: инициализация, статика, кинематический игрок, шаг мира
(async () => {
  try {
    const ph = new Physics();
    await ph.init();
    ph.reset();
    ph.addStaticBox(new THREE.Vector3(0, -2, 0), new THREE.Vector3(20, 1, 20));
    ph.createPlayer(new THREE.Vector3(0, 1.6, 0));
    ph.setPlayerPos(new THREE.Vector3(0, 1.6, -1));
    for (let i = 0; i < 10; i++) ph.step();
    ph.dispose();
    ok('Rapier: мир, статика, кинематический игрок');
  } catch (e: any) { bad('Rapier: ' + (e?.message || e)); }

  // 9. у каждого уровня есть всё нужное для загрузки
  tryIt('уровни загружаемы (данные + модели)', () => {
    for (const l of LEVELS) {
      for (const en of l.enemies) spawnEnemy(scene, en.id, new THREE.Vector3(...en.pos));
      if (l.boss) spawnBoss(scene, l.boss.id, new THREE.Vector3(...l.boss.pos));
      for (const lv of l.levers) spawnLever(scene, lv.id, lv.type, new THREE.Vector3(...lv.pos), { order: lv.order, magic: lv.magic, doorId: lv.doorId });
      for (const d of l.doors) spawnDoor(scene, d.id, new THREE.Vector3(...d.pos), new THREE.Vector3(...d.size));
      for (const p of l.pickups) spawnPickup(scene, p.kind, new THREE.Vector3(...p.pos), p.data);
    }
  });

  console.log(fails === 0 ? '\nOK: смоук-тест пройден' : `\nОШИБОК: ${fails}`);
  process.exit(fails === 0 ? 0 : 1);
})();
