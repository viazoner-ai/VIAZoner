// Проверка целостности данных уровней: ссылки, головоломки, страницы, боссы
import { LEVELS, getLevel } from '../src/levels/levels';
import { BESTIARY, BOSSES } from '../src/game/types';

let errs = 0;
const fail = (m: string) => { console.log('  ✗ ' + m); errs++; };

for (const l of LEVELS) {
  console.log(`Уровень ${l.id}: ${l.name}`);
  const ids = new Set<string>();
  const uniq = (id: string, what: string) => {
    if (ids.has(id)) fail(`дубликат id ${id} (${what})`);
    ids.add(id);
  };
  const doorIds = new Set(l.doors.map((d) => d.id));
  const puzzleTypes = new Set<string>();

  for (const lv of l.levers) {
    uniq(lv.id, 'lever');
    puzzleTypes.add(lv.type);
    if (lv.doorId && !doorIds.has(lv.doorId)) fail(`рычаг ${lv.id} ссылается на несуществующую дверь ${lv.doorId}`);
    if (lv.type === 'B' && typeof lv.order !== 'number') fail(`рычаг B ${lv.id} без order`);
    if (lv.type === 'F' && !lv.magic) fail(`кристалл F ${lv.id} без magic`);
  }
  for (const p of l.plates) {
    uniq(p.id, 'plate');
    if (p.doorId && !doorIds.has(p.doorId)) fail(`плита ${p.id} ссылается на несуществующую дверь ${p.doorId}`);
  }
  for (const d of l.doors) uniq(d.id, 'door');
  for (const w of l.breakWalls) uniq(w.id, 'wall');
  // головоломки: рычаги — свои типы, плиты = D, разрушаемые стены = E
  if (l.plates.length) puzzleTypes.add('D');
  if (l.breakWalls.length) puzzleTypes.add('E');
  for (const e of l.enemies) {
    if (!(BESTIARY as any)[e.id]) fail(`неизвестный враг ${e.id}`);
  }
  if (l.boss) {
    if (!(BOSSES as any)[l.boss.id]) fail(`неизвестный босс ${l.boss.id}`);
    for (const g of l.boss.gateDoors || []) if (!doorIds.has(g)) fail(`босс ${l.boss.id}: нет двери ${g}`);
  }
  // страницы: пикап page, pagePos в мире, либо выпадает с босса; ур.8 — в алтаре
  const pagePickups = l.pickups.filter((p) => p.kind === 'page');
  const hasPage = l.id === 8 || l.pageFromBoss || pagePickups.length > 0 || !!l.pagePos;
  if (!hasPage) fail('нет страницы на уровне');
  if (l.pageFromBoss && !l.boss && l.id !== 8) fail('страница с босса, но босса нет');
  // минимум 2 разных типа головоломок
  if (l.id !== 8 && puzzleTypes.size < 2) fail(`менее 2 типов головоломок: ${[...puzzleTypes].join(',')}`);
  // рычагов должно быть достаточно для портала
  const leverCount = l.levers.length;
  if (l.id !== 8 && leverCount < 2) fail(`рычагов ${leverCount} < 2`);
  // проверка: объекты не должны стоять внутри стен/колонн
  const solid = l.boxes.filter((b) => b.size[1] >= 2 && b.size[0] <= 20 && b.size[2] <= 20);
  const inWall = (x: number, y: number, z: number) => solid.some((b) =>
    Math.abs(x - b.pos[0]) < b.size[0] / 2 + 0.5 && Math.abs(z - b.pos[2]) < b.size[2] / 2 + 0.5 &&
    y + 1.6 > b.pos[1] - b.size[1] / 2 && y < b.pos[1] + b.size[1] / 2);
  for (const lv of l.levers) if (inWall(lv.pos[0], lv.pos[1], lv.pos[2])) fail(`рычаг ${lv.id} внутри стены (${lv.pos.join(',')})`);
  for (const p of l.pickups) if (inWall(p.pos[0], p.pos[1], p.pos[2])) fail(`пикап ${p.kind} внутри стены (${p.pos.join(',')})`);
  for (const pl of l.plates) if (inWall(pl.pos[0], pl.pos[1], pl.pos[2])) fail(`плита ${pl.id} внутри стены`);
  if (inWall(l.spawn[0], l.spawn[1], l.spawn[2])) fail('точка старта внутри стены');
  if (inWall(l.portalPos[0], l.portalPos[1], l.portalPos[2])) fail('портал внутри стены');

  // достижимость: от точки старта до портала, рычагов и страницы (обход по сетке 0.5 м)
  {
    const step = 0.5;
    const feet = 0.25;
    const blocked = (x: number, z: number) => {
      if (Math.abs(x) > l.bounds - 0.6 || Math.abs(z) > l.bounds - 0.6) return true;
      for (const b of l.boxes) {
        const top = b.pos[1] + b.size[1] / 2;
        const bottom = b.pos[1] - b.size[1] / 2;
        if (feet > top - 0.15) continue;
        if (feet + 1.7 < bottom) continue;
        if (Math.abs(x - b.pos[0]) < b.size[0] / 2 + 0.35 && Math.abs(z - b.pos[2]) < b.size[2] / 2 + 0.35) return true;
      }
      return false;
    };
    const key = (x: number, z: number) => `${Math.round(x / step)},${Math.round(z / step)}`;
    const seen = new Set<string>([key(l.spawn[0], l.spawn[2])]);
    const queue: [number, number][] = [[l.spawn[0], l.spawn[2]]];
    while (queue.length) {
      const [x, z] = queue.pop()!;
      for (const [dx, dz] of [[step, 0], [-step, 0], [0, step], [0, -step]]) {
        const nx = x + dx;
        const nz = z + dz;
        const k = key(nx, nz);
        if (seen.has(k) || blocked(nx, nz)) continue;
        seen.add(k);
        queue.push([nx, nz]);
      }
    }
    const reachable = (px: number, pz: number, r: number) => {
      for (let a = -r; a <= r; a += step) {
        for (let bb = -r; bb <= r; bb += step) if (seen.has(key(px + a, pz + bb))) return true;
      }
      return false;
    };
    if (!reachable(l.portalPos[0], l.portalPos[2], 3)) fail('портал недостижим от точки старта (игрок «застрянет» на уровне)');
    for (const lv of l.levers) if (!reachable(lv.pos[0], lv.pos[2], 1.5)) fail(`рычаг ${lv.id} недостижим`);
    // пикапы на площадках (подъёмах) проверяем отдельно: до них доходят по лестнице
    for (const p of l.pickups) {
      if (p.pos[1] > 0.5) continue;
      if (!reachable(p.pos[0], p.pos[2], 1.5)) fail(`пикап ${p.kind} недостижим (${p.pos.join(',')})`);
    }
    console.log(`  проходимость: клеток ${seen.size}`);
  }

  const findPickups = l.pickups.filter((p) => p.kind === 'find');
  console.log(`  головоломки: ${[...puzzleTypes].sort().join(',') || '—'} | рычагов ${leverCount} | врагов ${l.enemies.length} | босс ${l.boss?.id || '—'} | находок ${findPickups.length}`);
}

// уровни 1..8 существуют
for (let i = 1; i <= 8; i++) if (!getLevel(i)) fail(`нет уровня ${i}`);

console.log(errs === 0 ? '\nOK: данные уровней согласованы' : `\nОШИБОК: ${errs}`);
process.exit(errs === 0 ? 0 : 1);
