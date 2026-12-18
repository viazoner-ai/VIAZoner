// Уровни 1–8: хаб + спицы (Hexen), вертикальные связи, головоломки A–G
import * as THREE from 'three';
import type { PuzzleType, MagicType } from '../game/types';

export interface BoxDef { pos: [number, number, number]; size: [number, number, number]; color: number; }
export type ZoneKind = 'path' | 'road' | 'water' | 'swamp' | 'grass' | 'sand' | 'pavement' | 'ice' | 'dirt' | 'stone' | 'moss' | 'bone' | 'rust' | 'rock';
/** Покрытие участка земли: тропа, дорога, вода, болото, трава… */
export interface ZoneDef { kind: ZoneKind; rect: [number, number, number, number]; y?: number; hazard?: boolean }
export interface LeverDef { id: string; type: PuzzleType; pos: [number, number, number]; order?: number; magic?: MagicType; doorId?: string; }
export interface EnemySpawn { id: string; pos: [number, number, number]; }
export interface PickupDef { kind: 'page' | 'potion' | 'health' | 'mana' | 'find'; pos: [number, number, number]; data?: any; }

export interface LevelDef {
  id: number;
  name: string;
  theme: string;
  sky: number;
  fog: number;
  fogDensity: number;
  ambient: number;
  groundColor: number;
  spawn: [number, number, number];
  portalPos: [number, number, number];
  bounds: number; // полуразмер карты
  boxes: BoxDef[];
  levers: LeverDef[];
  plates: { id: string; pos: [number, number, number]; doorId?: string }[];
  doors: { id: string; pos: [number, number, number]; size: [number, number, number] }[];
  breakWalls: { id: string; pos: [number, number, number]; size: [number, number, number] }[];
  enemies: EnemySpawn[];
  boss?: { id: string; pos: [number, number, number]; gateDoors?: string[] };
  pickups: PickupDef[];
  pagePos: [number, number, number];
  pageFromBoss?: boolean;
  hazards?: { pos: [number, number, number]; size: [number, number, number]; kind: 'poison' | 'lava' | 'ice' | 'heal' }[];
  /** покрытия земли: где трава, где дорога, где вода, где болото */
  zones?: ZoneDef[];
  notes: string[];
}

function wall(x: number, z: number, w: number, h: number, d: number, color: number, y = 0): BoxDef {
  return { pos: [x, y + h / 2, z], size: [w, h, d], color };
}
function floor(x: number, z: number, w: number, d: number, color: number, y = 0): BoxDef {
  return { pos: [x, y, z], size: [w, 0.5, d], color };
}
function stairs(x: number, z: number, steps: number, dir: 'x' | 'z', color: number, y0 = 0): BoxDef[] {
  const out: BoxDef[] = [];
  for (let i = 0; i < steps; i++) {
    const h = 0.4 + i * 0.35;
    const px = dir === 'x' ? x + i * 1.2 : x;
    const pz = dir === 'z' ? z + i * 1.2 : z;
    out.push({ pos: [px, y0 + h / 2, pz], size: dir === 'x' ? [1.2, h, 2.4] : [2.4, h, 1.2], color });
  }
  return out;
}

// ============ Генераторы построек: пещеры, замки, мосты, подъёмы ============

/** Пещера: три стены, потолок и вход с юга (+z). */
function cave(cx: number, cz: number, w: number, d: number, h: number, color: number, accent = color): BoxDef[] {
  const t = 0.8;
  const gap = 7;
  const side = Math.max(1.5, (w - gap) / 2);
  return [
    wall(cx, cz - d / 2, w, h, t, color),
    wall(cx - w / 2, cz, t, h, d, color),
    wall(cx + w / 2, cz, t, h, d, color),
    wall(cx - (gap / 2 + side / 2), cz + d / 2, side, h, t, color),
    wall(cx + (gap / 2 + side / 2), cz + d / 2, side, h, t, color),
    { pos: [cx, h + 0.25, cz], size: [w + 1.2, 0.5, d + 1.2], color: accent },
    wall(cx - w / 4, cz - d / 4, 0.9, h, 0.9, accent),
    wall(cx + w / 4, cz + d / 4, 0.9, h, 0.9, accent),
  ];
}

/** Замок: стены с воротами на юге, угловые башни и зубцы. */
function castle(cx: number, cz: number, w: number, d: number, h: number, color: number, accent: number): BoxDef[] {
  const t = 1;
  const gate = 6;
  const seg = Math.max(2, (w - gate) / 2);
  const out: BoxDef[] = [
    wall(cx, cz - d / 2, w, h, t, color),
    wall(cx - w / 2, cz, t, h, d, color),
    wall(cx + w / 2, cz, t, h, d, color),
    wall(cx - (gate / 2 + seg / 2), cz + d / 2, seg, h, t, color),
    wall(cx + (gate / 2 + seg / 2), cz + d / 2, seg, h, t, color),
  ];
  // угловые башни
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    out.push(wall(cx + (sx * w) / 2, cz + (sz * d) / 2, 2.4, h + 3, 2.4, accent));
  }
  // зубцы по верху стен
  for (let i = -w / 2 + 2; i <= w / 2 - 2; i += 3) {
    out.push(wall(cx + i, cz - d / 2, 1.2, 1.2, 1.2, accent, h));
    out.push(wall(cx + i, cz + d / 2, 1.2, 1.2, 1.2, accent, h));
  }
  for (let i = -d / 2 + 2; i <= d / 2 - 2; i += 3) {
    out.push(wall(cx - w / 2, cz + i, 1.2, 1.2, 1.2, accent, h));
    out.push(wall(cx + w / 2, cz + i, 1.2, 1.2, 1.2, accent, h));
  }
  return out;
}

/** Мост: настил и низкие перила (проходимый). */
function bridge(cx: number, cz: number, len: number, width: number, color: number, axis: 'x' | 'z' = 'z'): BoxDef[] {
  const deck: BoxDef = axis === 'z'
    ? { pos: [cx, 0.2, cz], size: [width, 0.4, len], color }
    : { pos: [cx, 0.2, cz], size: [len, 0.4, width], color };
  const rail = 0.25;
  const rails: BoxDef[] = axis === 'z'
    ? [
        { pos: [cx - width / 2 + rail, 0.7, cz], size: [rail, 0.6, len], color },
        { pos: [cx + width / 2 - rail, 0.7, cz], size: [rail, 0.6, len], color },
      ]
    : [
        { pos: [cx, 0.7, cz - width / 2 + rail], size: [len, 0.6, rail], color },
        { pos: [cx, 0.7, cz + width / 2 - rail], size: [len, 0.6, rail], color },
      ];
  return [deck, ...rails];
}

/** Подъём: лестница вверх на площадку с бортиком (для «верхних» карманов). */
function rise(cx: number, cz: number, platformW: number, platformD: number, h: number, color: number, accent = color) {
  const steps = Math.max(2, Math.round(h / 0.4));
  const out: BoxDef[] = [];
  for (let i = 0; i < steps; i++) {
    const sh = (h / steps) * (i + 1);
    out.push({ pos: [cx, sh / 2, cz + platformD / 2 + (steps - i) * 1.1], size: [platformW * 0.6, sh, 1.1], color });
  }
  out.push({ pos: [cx, h / 2, cz], size: [platformW, h, platformD], color: accent });
  return out;
}

export const LEVELS: LevelDef[] = [
  // ============ УРОВЕНЬ 1: Пробуждение (лес) ============
  {
    id: 1, name: 'Пробуждение', theme: 'forest',
    sky: 0x87ceeb, fog: 0xcfe8ff, fogDensity: 0.012, ambient: 0xffffff,
    groundColor: 0x3d6b2f,
    spawn: [0, 1, 18], portalPos: [0, 0, 0],
    bounds: 30,
    boxes: [
      floor(0, 0, 60, 60, 0x3d6b2f),
      // центральная арка
      wall(-2, -2, 0.8, 4, 0.8, 0x696969), wall(2, -2, 0.8, 4, 0.8, 0x696969),
      // лесной проход (налево, -X): поваленные деревья
      wall(-12, 8, 6, 1.2, 1.2, 0x5c4033), wall(-14, 12, 1.2, 1.2, 6, 0x5c4033),
      wall(-18, 6, 8, 3, 0.6, 0x2d4a22), wall(-18, 14, 8, 3, 0.6, 0x2d4a22),
      // пещера (направо, +X): стены пещеры
      wall(14, 6, 0.6, 4, 10, 0x555555), wall(14, -6, 0.6, 4, 10, 0x555555),
      wall(20, 0, 0.6, 4, 14, 0x555555),
      // уступы пещеры (вертикаль)
      floor(16, 2, 3, 3, 0x666666, 1.2), floor(18, -2, 3, 3, 0x666666, 2.4),
      // водопад (секрет за ним)
      wall(8, -16, 6, 5, 0.6, 0x4682b4), floor(8, -14, 6, 3, 0x87ceeb, 0.1),
      wall(5, -18, 0.6, 4, 5, 0x555555), wall(11, -18, 0.6, 4, 5, 0x555555),
      // каменные лестницы на стены (вертикаль)
      ...stairs(-6, 4, 6, 'x', 0x696969),
      floor(-6, 4, 8, 3, 0x696969, 2.5),
      // граница
      wall(0, -30, 60, 4, 1, 0x2d4a22), wall(0, 30, 60, 4, 1, 0x2d4a22),
      wall(-30, 0, 1, 4, 60, 0x2d4a22), wall(30, 0, 1, 4, 60, 0x2d4a22),
    ],
    levers: [
      { id: 'l1-1', type: 'A', pos: [-18, 0, 10] }, // за дубом
      { id: 'l1-2', type: 'A', pos: [19, 0, -2] }, // за разрушаемой стеной (стена отдельно)
    ],
    plates: [{ id: 'p1-1', pos: [8, 0, -12], doorId: 'd1-1' }],
    doors: [{ id: 'd1-1', pos: [8, 1.5, -17], size: [4, 3, 0.4] }],
    breakWalls: [{ id: 'bw1-1', pos: [17, 1.5, -2], size: [0.4, 3, 3] }],
    enemies: [
      { id: 'Stalker', pos: [-10, 0, 10] }, { id: 'Stalker', pos: [-12, 0, 12] },
      { id: 'Stalker', pos: [10, 0, 4] }, { id: 'Ettin', pos: [12, 0, -4] },
    ],
    pickups: [
      { kind: 'find', pos: [0, 0, 16], data: { findId: 'slingshot-start', label: 'Рогатка' } },
      { kind: 'potion', pos: [2, 0, 16], data: { potion: 'heal' } },
      { kind: 'health', pos: [-6, 0, 4] },
    ],
    pagePos: [8, 0, -20],
    hazards: [{ pos: [8, 0, -14], size: [6, 0.5, 3], kind: 'heal' }],
    notes: ['Рычаг 1 — за дубом (A). Рычаг 2 — за разрушаемой стеной (E). Страница — за водопадом, плита (D).'],
  },
  // ============ УРОВЕНЬ 2: Гнилые топи ============
  {
    id: 2, name: 'Гнилые топи', theme: 'swamp',
    sky: 0x6b7c5e, fog: 0x8a9a7b, fogDensity: 0.02, ambient: 0xddddcc,
    groundColor: 0x4a5d3a,
    spawn: [0, 1, 22], portalPos: [0, 0, 0],
    bounds: 32,
    boxes: [
      floor(0, 0, 64, 64, 0x4a5d3a),
      // настил над водой
      floor(0, 18, 4, 12, 0x5c4033), floor(0, 8, 4, 8, 0x5c4033),
      // болото: кочки и мостки
      floor(-8, 4, 3, 3, 0x6b7c4a, 0.3), floor(-12, 0, 3, 3, 0x6b7c4a, 0.3),
      floor(-10, 2, 2, 2, 0x5c4033, 0.4),
      // руины с колоннами (рычаг 1)
      wall(-16, -6, 0.8, 5, 0.8, 0x8a8a7a), wall(-16, -10, 0.8, 5, 0.8, 0x8a8a7a),
      wall(-20, -8, 0.8, 5, 0.8, 0x8a8a7a), wall(-14, -8, 0.8, 5, 0.8, 0x8a8a7a),
      floor(-16, -8, 8, 8, 0x7a7a6a),
      // пещера сбоку
      wall(12, 10, 0.6, 4, 10, 0x444444), wall(12, 0, 0.6, 4, 10, 0x444444),
      wall(18, 5, 0.6, 4, 12, 0x444444),
      // ниша с рычагом 2 (плита)
      wall(16, 8, 0.6, 3, 4, 0x555555), wall(16, 2, 0.6, 3, 4, 0x555555),
      // арена Маулотавра (за решёткой, открывается после рычагов)
      wall(-6, -14, 0.4, 3, 8, 0x333333), wall(6, -14, 0.4, 3, 8, 0x333333),
      wall(0, -18, 12, 3, 0.4, 0x333333),
      // лестницы
      ...stairs(-4, 12, 5, 'z', 0x5c4033),
      floor(-4, 12, 3, 6, 0x5c4033, 2.0),
      wall(0, -32, 64, 4, 1, 0x3a4a2e), wall(0, 32, 64, 4, 1, 0x3a4a2e),
      wall(-32, 0, 1, 4, 64, 0x3a4a2e), wall(32, 0, 1, 4, 64, 0x3a4a2e),
    ],
    levers: [
      { id: 'l2-1', type: 'A', pos: [-16, 0, -8] },
      { id: 'l2-2', type: 'D', pos: [16, 0, 5] },
    ],
    plates: [{ id: 'p2-1', pos: [14, 0, 5], doorId: 'd2-1' }],
    doors: [
      { id: 'd2-1', pos: [15, 1.5, 5], size: [0.4, 3, 3] },
      { id: 'd2-arena', pos: [0, 1.5, -10], size: [12, 3, 0.4] },
    ],
    breakWalls: [{ id: 'bw2-1', pos: [17, 1.5, 8], size: [0.4, 3, 3] }],
    enemies: [
      { id: 'Ophidian', pos: [-10, 0, 2] }, { id: 'Ophidian', pos: [-12, 0, 0] },
      { id: 'CentaurArcher', pos: [-16, 0, -4] }, { id: 'CentaurArcher', pos: [14, 0, 8] },
      { id: 'Stalker', pos: [12, 0, 2] }, { id: 'Ettin', pos: [16, 0, 10] },
    ],
    boss: { id: 'Maulotaur', pos: [0, 0, -14], gateDoors: ['d2-arena'] },
    pickups: [
      { kind: 'find', pos: [0, 0, 20], data: { findId: 'crossbow', label: 'Ручной арбалет' } },
      { kind: 'potion', pos: [2, 0, 20], data: { potion: 'heal' } },
      { kind: 'find', pos: [0, 0, -14], data: { findId: 'leather-gloves', label: 'Кожаные перчатки' } },
      { kind: 'health', pos: [0, 0, 12] },
    ],
    pagePos: [0, 0, -14],
    pageFromBoss: true,
    hazards: [{ pos: [0, 0, 14], size: [10, 0.5, 8], kind: 'poison' }],
    notes: ['Рычаг 1 — на колонне (A). Рычаг 2 — за плитой (D). Арена открывается после рычагов. Страница — с Маулотавра.'],
  },
  // ============ УРОВЕНЬ 3: Костяной лес ============
  {
    id: 3, name: 'Костяной лес', theme: 'bones',
    sky: 0x1a1a2e, fog: 0x2a2a3e, fogDensity: 0.03, ambient: 0x8888aa,
    groundColor: 0x2e2e2e,
    spawn: [0, 1, 22], portalPos: [0, 0, 0],
    bounds: 32,
    boxes: [
      floor(0, 0, 64, 64, 0x2e2e2e),
      // мёртвый лес
      wall(-10, 10, 0.5, 6, 0.5, 0x3a3a3a), wall(-12, 8, 0.5, 6, 0.5, 0x3a3a3a),
      wall(10, 10, 0.5, 6, 0.5, 0x3a3a3a), wall(12, 8, 0.5, 6, 0.5, 0x3a3a3a),
      // проход к склепу (открывается тотемами)
      wall(-4, 6, 0.6, 4, 0.6, 0x555555), wall(4, 6, 0.6, 4, 0.6, 0x555555),
      // склеп: винтовая лестница вниз (упрощённо — спуск)
      floor(0, -8, 10, 10, 0x3a3a3a, -1.5),
      wall(-5, -8, 0.6, 4, 10, 0x444444), wall(5, -8, 0.6, 4, 10, 0x444444),
      wall(0, -13, 10, 4, 0.6, 0x444444),
      // часовня
      wall(-14, -14, 0.6, 4, 8, 0x666666), wall(-14, -22, 0.6, 4, 8, 0x666666),
      wall(-18, -18, 0.6, 4, 8, 0x666666),
      // лестницы
      ...stairs(0, 2, 6, 'z', 0x555555),
      wall(0, -32, 64, 4, 1, 0x1a1a1a), wall(0, 32, 64, 4, 1, 0x1a1a1a),
      wall(-32, 0, 1, 4, 64, 0x1a1a1a), wall(32, 0, 1, 4, 64, 0x1a1a1a),
    ],
    levers: [
      { id: 'l3-t1', type: 'G', pos: [-8, 0, 12] },
      { id: 'l3-t2', type: 'G', pos: [8, 0, 12] },
      { id: 'l3-t3', type: 'G', pos: [-8, 0, 6] },
      { id: 'l3-t4', type: 'G', pos: [8, 0, 6] },
      { id: 'l3-b1', type: 'B', pos: [-2, 0, -8], order: 1, magic: 'fire' },
      { id: 'l3-b2', type: 'B', pos: [0, 0, -8], order: 2, magic: 'ice' },
      { id: 'l3-b3', type: 'B', pos: [2, 0, -8], order: 3, magic: 'lightning' },
      { id: 'l3-3', type: 'C', pos: [-16, 0, -18], doorId: 'd3-1' },
    ],
    plates: [],
    doors: [{ id: 'd3-1', pos: [0, 1.5, -3], size: [8, 3, 0.4] }],
    breakWalls: [{ id: 'bw3-1', pos: [-10, 1.5, 10], size: [3, 3, 0.4] }],
    enemies: [
      { id: 'Banshee', pos: [-8, 0, 10] }, { id: 'Banshee', pos: [8, 0, 10] },
      { id: 'Reiver', pos: [-10, 0, 8] }, { id: 'Reiver', pos: [10, 0, 8] },
      { id: 'CentaurSwordsman', pos: [-14, 0, -16] }, { id: 'CentaurSwordsman', pos: [-12, 0, -20] },
      { id: 'Afrit', pos: [0, 0, -8] },
    ],
    pickups: [
      { kind: 'find', pos: [0, 0, -10], data: { findId: 'ice-sphere', label: 'Сфера Льда' } },
      { kind: 'find', pos: [0, 0, 12], data: { findId: 'magic-crystal', label: 'Магический кристалл' } },
      { kind: 'potion', pos: [2, 0, 20], data: { potion: 'heal' } },
    ],
    pagePos: [-10, 0, 12],
    hazards: [],
    notes: ['4 тотема (G) → проход. 3 рычага (B): огонь→лёд→молния. Рычаг 3 (C) за дверью. Страница за тотемом (E).'],
  },
  // ============ УРОВЕНЬ 4: Пески Забвения ============
  {
    id: 4, name: 'Пески Забвения', theme: 'desert',
    sky: 0xffd700, fog: 0xe8c87a, fogDensity: 0.015, ambient: 0xfff2cc,
    groundColor: 0xd4a574,
    spawn: [0, 1, 24], portalPos: [0, 0, 0],
    bounds: 34,
    boxes: [
      floor(0, 0, 68, 68, 0xd4a574),
      // дюны
      floor(-12, 10, 8, 8, 0xe8c87a, 1.0), floor(12, 12, 8, 8, 0xe8c87a, 1.5),
      // оазис
      floor(0, -6, 10, 10, 0x2e8b57),
      wall(-5, -6, 0.5, 3, 0.5, 0x5c4033), wall(5, -6, 0.5, 3, 0.5, 0x5c4033),
      // гробница: вход через трещину
      wall(14, -14, 0.6, 4, 10, 0x8b7355), wall(14, -24, 0.6, 4, 10, 0x8b7355),
      wall(20, -19, 0.6, 4, 10, 0x8b7355),
      floor(16, -19, 8, 10, 0x6b5a3e),
      // саркофаг
      floor(18, -19, 2, 3, 0x8b0000, 0.5),
      // арена Виверны
      wall(-8, -18, 0.6, 3, 8, 0x8b7355), wall(8, -18, 0.6, 3, 8, 0x8b7355),
      wall(-4, -22, 0.8, 4, 0.8, 0x696969), wall(4, -22, 0.8, 4, 0.8, 0x696969),
      ...stairs(-6, 14, 5, 'z', 0x8b7355),
      wall(0, -34, 68, 4, 1, 0xb8935a), wall(0, 34, 68, 4, 1, 0xb8935a),
      wall(-34, 0, 1, 4, 68, 0xb8935a), wall(34, 0, 1, 4, 68, 0xb8935a),
    ],
    levers: [
      { id: 'l4-1', type: 'A', pos: [0, 0, -6] },
      { id: 'l4-f1', type: 'F', pos: [16.5, 0, -16], magic: 'fire' },
      { id: 'l4-f2', type: 'F', pos: [16, 0, -19], magic: 'ice' },
      { id: 'l4-f3', type: 'F', pos: [16.5, 0, -22], magic: 'lightning' },
      { id: 'l4-2', type: 'A', pos: [18, 0, -19] },
    ],
    plates: [{ id: 'p4-1', pos: [-8, 0, 12], doorId: 'd4-1' }],
    doors: [{ id: 'd4-1', pos: [0, 1.5, 2], size: [8, 3, 0.4] }],
    breakWalls: [],
    enemies: [
      { id: 'Slaughtaur', pos: [-10, 0, 10] }, { id: 'Slaughtaur', pos: [10, 0, 10] },
      { id: 'Slaughtaur', pos: [0, 0, 14] },
      { id: 'Golem', pos: [16, 0, -16] }, { id: 'Golem', pos: [16, 0, -22] },
      { id: 'Afrit', pos: [0, 0, -4] }, { id: 'Afrit', pos: [2, 0, -8] },
      { id: 'Ophidian', pos: [-4, 0, -6] },
    ],
    boss: { id: 'DeathWyvern', pos: [0, 0, -20] },
    pickups: [
      { kind: 'find', pos: [16, 0, -19], data: { findId: 'magazine', label: 'Магазин арбалета' } },
      { kind: 'potion', pos: [2, 0, 22], data: { potion: 'heal' } },
      { kind: 'potion', pos: [8, 0, 6], data: { potion: 'firebomb' } },
      { kind: 'potion', pos: [0, 0, -12], data: { potion: 'firebomb' } },
      { kind: 'health', pos: [0, 0, -6] },
    ],
    pagePos: [0, 0, -20],
    pageFromBoss: true,
    hazards: [{ pos: [0, 0, -6], size: [10, 0.5, 10], kind: 'heal' }],
    notes: ['Плита (D) → оазис. Рычаг 1 (A). Кристаллы (F): огонь/лёд/молния → рычаг 2. Страница — с Виверны.'],
  },
  // ============ УРОВЕНЬ 5: Крепость Чёрного Рыцаря ============
  {
    id: 5, name: 'Крепость Чёрного Рыцаря', theme: 'fortress',
    sky: 0x2e2e3e, fog: 0x3a3a4e, fogDensity: 0.02, ambient: 0xaaaaaa,
    groundColor: 0x4a4a4a,
    spawn: [0, 1, 26], portalPos: [0, 0, 0],
    bounds: 36,
    boxes: [
      floor(0, 0, 72, 72, 0x4a4a4a),
      // ров + мост
      floor(0, 18, 12, 4, 0x2e4a5e, 0.2),
      // стены крепости
      wall(-14, 14, 28, 6, 1, 0x555555), wall(14, 14, 1, 6, 10, 0x555555), wall(-14, 14, 1, 6, 10, 0x555555),
      // башня с винтовой лестницей
      wall(18, 10, 0.6, 8, 0.6, 0x555555), wall(22, 10, 0.6, 8, 0.6, 0x555555),
      floor(20, 10, 6, 6, 0x666666, 6),
      ...stairs(18, 14, 8, 'z', 0x555555),
      // главный зал с колоннами
      wall(-8, -6, 0.8, 5, 0.8, 0x777777), wall(8, -6, 0.8, 5, 0.8, 0x777777),
      wall(-8, -12, 0.8, 5, 0.8, 0x777777), wall(8, -12, 0.8, 5, 0.8, 0x777777),
      floor(0, -9, 18, 10, 0x666666),
      // подземелье (решётка в полу)
      floor(0, -18, 12, 8, 0x2e2e2e, -1.5),
      wall(-6, -18, 0.6, 4, 8, 0x444444), wall(6, -18, 0.6, 4, 8, 0x444444),
      // сокровищница
      wall(-4, -26, 0.6, 4, 6, 0x8b0000), wall(4, -26, 0.6, 4, 6, 0x8b0000),
      wall(0, -29, 8, 4, 0.6, 0x8b0000),
      floor(0, -26, 8, 6, 0x5c1a1a),
      wall(0, -36, 72, 4, 1, 0x333333), wall(0, 36, 72, 4, 1, 0x333333),
      wall(-36, 0, 1, 4, 72, 0x333333), wall(36, 0, 1, 4, 72, 0x333333),
    ],
    levers: [
      { id: 'l5-wall', type: 'A', pos: [-12, 0, 12] },
      { id: 'l5-1', type: 'A', pos: [20, 0, 10] },
      { id: 'l5-2', type: 'A', pos: [8, 0, -4.5] },
      { id: 'l5-b1', type: 'B', pos: [-2, 0, -18], order: 1 },
      { id: 'l5-b2', type: 'B', pos: [0, 0, -18], order: 2 },
      { id: 'l5-b3', type: 'B', pos: [2, 0, -18], order: 3 },
      { id: 'l5-b4', type: 'B', pos: [4, 0, -18], order: 4 },
    ],
    plates: [],
    doors: [
      { id: 'd5-bridge', pos: [0, 0.8, 18], size: [4, 1.6, 4] },
      { id: 'd5-yard', pos: [0, 1.5, 12], size: [10, 3, 0.4] },
      { id: 'd5-dungeon', pos: [0, 1.5, -14], size: [10, 3, 0.4] },
      { id: 'd5-lich', pos: [0, 1.5, -22], size: [8, 3, 0.4] },
      { id: 'd5-treasury', pos: [0, 1.5, -23], size: [8, 3, 0.4] },
    ],
    breakWalls: [],
    enemies: [
      { id: 'CentaurSwordsman', pos: [-6, 0, 8] }, { id: 'CentaurSwordsman', pos: [6, 0, 8] },
      { id: 'CentaurSwordsman', pos: [0, 0, 4] },
      { id: 'Golem', pos: [0, 0, -9] }, { id: 'Golem', pos: [0, 0, -18] },
      { id: 'Revenant', pos: [-4, 0, -18] }, { id: 'Revenant', pos: [4, 0, -18] },
      { id: 'DarkBishop', pos: [-6, 0, -10] }, { id: 'DarkBishop', pos: [6, 0, -10] },
    ],
    boss: { id: 'IronLich', pos: [0, 0, -20], gateDoors: ['d5-treasury'] },
    pickups: [
      { kind: 'find', pos: [0, 0, -26], data: { findId: 'firebook', label: 'Книга Огня' } },
      { kind: 'find', pos: [2, 0, -18], data: { findId: 'lightning-rod', label: 'Жезл Молний' } },
      { kind: 'find', pos: [-2, 0, -18], data: { findId: 'ethereal-crystal', label: 'Эфирный кристалл' } },
      { kind: 'potion', pos: [2, 0, 24], data: { potion: 'heal' } },
    ],
    pagePos: [0, 0, -26],
    notes: ['Рычаг на стене → мост. Башня → рычаг 1. Колонна → рычаг 2 → подземелье. Последовательность (B, 4). Лич блокирует сокровищницу.'],
  },
  // ============ УРОВЕНЬ 6: Подземелья Крепости ============
  {
    id: 6, name: 'Подземелья Крепости', theme: 'dungeon',
    sky: 0x0a0a0a, fog: 0x1a1a1a, fogDensity: 0.04, ambient: 0x666666,
    groundColor: 0x2a2a2a,
    spawn: [0, 1, 24], portalPos: [0, 0, 0],
    bounds: 34,
    boxes: [
      floor(0, 0, 68, 68, 0x2a2a2a),
      // тюрьма: 3 камеры
      wall(-12, 12, 0.6, 4, 8, 0x444444), wall(-12, 4, 0.6, 4, 8, 0x444444),
      wall(-16, 8, 0.6, 4, 8, 0x444444),
      wall(-6, 12, 0.6, 4, 8, 0x444444), wall(-6, 4, 0.6, 4, 8, 0x444444),
      wall(-2, 8, 0.6, 4, 8, 0x444444),
      // алтарь
      wall(8, 8, 0.6, 4, 8, 0x555555), wall(16, 8, 0.6, 4, 8, 0x555555),
      wall(9, 12, 2, 4, 0.6, 0x555555), wall(15, 12, 2, 4, 0.6, 0x555555), // проём в алтарь
      wall(12, 4, 8, 4, 0.6, 0x555555),
      floor(12, 8, 8, 8, 0x3a3a3a),
      // склад
      wall(-12, -12, 0.6, 4, 10, 0x4a4a4a), wall(-12, -22, 0.6, 4, 10, 0x4a4a4a),
      wall(-18, -17, 0.6, 4, 10, 0x4a4a4a),
      floor(-14, -17, 8, 10, 0x3a3a3a),
      // ящики
      floor(-14, -16, 2, 2, 0x5c4033, 0.8), floor(-12, -18, 2, 2, 0x5c4033, 0.8),
      // арена Хересиарха
      wall(-6, -16, 0.6, 4, 8, 0x333333), wall(6, -16, 0.6, 4, 8, 0x333333),
      wall(0, -20, 12, 4, 0.6, 0x333333),
      ...stairs(-4, 16, 5, 'z', 0x444444),
      wall(0, -34, 68, 4, 1, 0x1a1a1a), wall(0, 34, 68, 4, 1, 0x1a1a1a),
      wall(-34, 0, 1, 4, 68, 0x1a1a1a), wall(34, 0, 1, 4, 68, 0x1a1a1a),
    ],
    levers: [
      { id: 'l6-1', type: 'A', pos: [-14, 0, 8] },
      { id: 'l6-f1', type: 'F', pos: [10, 0, 6], magic: 'fire' },
      { id: 'l6-f2', type: 'F', pos: [12, 0, 8], magic: 'ice' },
      { id: 'l6-f3', type: 'F', pos: [14, 0, 6], magic: 'lightning' },
      { id: 'l6-f4', type: 'F', pos: [12, 0, 10], magic: 'acid' },
      { id: 'l6-2', type: 'A', pos: [18, 0, 10] },
    ],
    plates: [{ id: 'p6-1', pos: [-14, 0, -17], doorId: 'd6-1' }],
    doors: [
      { id: 'd6-1', pos: [-14, 1.5, -20], size: [4, 3, 0.4] },
      { id: 'd6-arena', pos: [0, 1.5, -12], size: [10, 3, 0.4] },
    ],
    breakWalls: [],
    enemies: [
      { id: 'Revenant', pos: [-10, 0, 8] }, { id: 'Revenant', pos: [-4, 0, 8] },
      { id: 'Revenant', pos: [0, 0, 10] },
      { id: 'Banshee', pos: [10, 0, 8] }, { id: 'Banshee', pos: [14, 0, 8] },
      { id: 'Golem', pos: [-14, 0, -16] }, { id: 'Golem', pos: [-12, 0, -18] },
      { id: 'ChaosSerpent', pos: [-14, 0, -20] }, { id: 'ChaosSerpent', pos: [-12, 0, -14] },
    ],
    boss: { id: 'Heresiarch', pos: [0, 0, -16], gateDoors: ['d6-arena'] },
    pickups: [
      { kind: 'find', pos: [-14, 0, -17], data: { findId: 'acid-wand', label: 'Жезл Кислоты' } },
      { kind: 'find', pos: [-13, 0, -17], data: { findId: 'crossbow-mechanism', label: 'Механизм арбалета' } },
      { kind: 'find', pos: [-16, 0, -17], data: { findId: 'unstable-crystal', label: 'Нестабильный кристалл' } },
      { kind: 'potion', pos: [-14, 0, 8], data: { potion: 'heal' } },
      { kind: 'potion', pos: [-10, 0, 8], data: { potion: 'heal' } },
      { kind: 'potion', pos: [0, 0, 8], data: { potion: 'heal' } },
      { kind: 'potion', pos: [6, 0, 6], data: { potion: 'acid' } },
      { kind: 'potion', pos: [18, 0, 8], data: { potion: 'firebomb' } },
    ],
    pagePos: [0, 0, -16],
    pageFromBoss: true,
    notes: ['Тюрьма → рычаг 1 (A). Алтарь: 4 кристалла (F) → рычаг 2. Склад: плита (D) → Хересиарх. Страница — с босса.'],
  },
  // ============ УРОВЕНЬ 7: Ледяные Чертоги ============
  {
    id: 7, name: 'Ледяные Чертоги', theme: 'ice',
    sky: 0x87ceeb, fog: 0xd0e8ff, fogDensity: 0.02, ambient: 0xffffff,
    groundColor: 0xd0e8ff,
    spawn: [0, 1, 24], portalPos: [0, 0, 0],
    bounds: 34,
    boxes: [
      floor(0, 0, 68, 68, 0xd0e8ff),
      // ледяные залы
      wall(-10, 10, 0.6, 4, 10, 0x87ceeb), wall(10, 10, 0.6, 4, 10, 0x87ceeb),
      wall(0, 15, 20, 4, 0.6, 0x87ceeb),
      floor(0, 10, 20, 10, 0xa0d8ef),
      // часовня
      wall(-14, -8, 0.6, 4, 8, 0xcccccc), wall(-14, -16, 0.6, 4, 8, 0xcccccc),
      wall(-18, -12, 0.6, 4, 8, 0xcccccc),
      // тронный зал
      wall(-8, -16, 0.6, 4, 10, 0xaaaaaa), wall(8, -16, 0.6, 4, 10, 0xaaaaaa),
      wall(0, -21, 16, 4, 0.6, 0xaaaaaa),
      floor(0, -16, 16, 10, 0xcccccc),
      // шипы (ледяные ловушки)
      floor(-4, 10, 2, 2, 0x00bfff, 0.2), floor(4, 10, 2, 2, 0x00bfff, 0.2),
      ...stairs(-6, 16, 5, 'z', 0x87ceeb),
      wall(0, -34, 68, 4, 1, 0x87ceeb), wall(0, 34, 68, 4, 1, 0x87ceeb),
      wall(-34, 0, 1, 4, 68, 0x87ceeb), wall(34, 0, 1, 4, 68, 0x87ceeb),
    ],
    levers: [
      { id: 'l7-b1', type: 'B', pos: [-3, 0, 10], order: 1 },
      { id: 'l7-b2', type: 'B', pos: [-1, 0, 10], order: 2 },
      { id: 'l7-b3', type: 'B', pos: [1, 0, 10], order: 3 },
      { id: 'l7-b4', type: 'B', pos: [3, 0, 10], order: 4 },
      { id: 'l7-chapel', type: 'A', pos: [-16, 0, -12] },
      { id: 'l7-triad1', type: 'C', pos: [-5.3, 0, -20], doorId: 'd7-t1' },
      { id: 'l7-triad2', type: 'C', pos: [0, 0, -20], doorId: 'd7-t2' },
      { id: 'l7-triad3', type: 'C', pos: [5.3, 0, -20], doorId: 'd7-t3' },
    ],
    plates: [],
    doors: [
      { id: 'd7-hall', pos: [0, 1.5, 5], size: [10, 3, 0.4] },
      { id: 'd7-throne', pos: [0, 1.5, -11], size: [10, 3, 0.4] },
      { id: 'd7-t1', pos: [-5.3, 1.5, -18.5], size: [5.3, 3, 0.4] },
      { id: 'd7-t2', pos: [0, 1.5, -18.5], size: [5.3, 3, 0.4] },
      { id: 'd7-t3', pos: [5.3, 1.5, -18.5], size: [5.3, 3, 0.4] },
    ],
    breakWalls: [],
    enemies: [
      { id: 'Wendigo', pos: [-6, 0, 10] }, { id: 'Wendigo', pos: [6, 0, 10] },
      { id: 'Reiver', pos: [-4, 0, 12] }, { id: 'Reiver', pos: [4, 0, 12] },
      { id: 'DarkBishop', pos: [-14, 0, -12] }, { id: 'DarkBishop', pos: [0, 0, -16] },
      { id: 'Banshee', pos: [-4, 0, -16] }, { id: 'Banshee', pos: [4, 0, -16] },
    ],
    boss: { id: 'TriadMage', pos: [0, 0, -16] },
    pickups: [
      { kind: 'find', pos: [-16, 0, -14], data: { findId: 'storm-staff', label: 'Посох Бури' } },
      { kind: 'find', pos: [-16, 0, -10], data: { findId: 'rune-stone', label: 'Рунный камень' } },
      { kind: 'find', pos: [-16, 0, -15], data: { findId: 'acid-tip', label: 'Кислотный наконечник' } },
      { kind: 'potion', pos: [2, 0, 22], data: { potion: 'heal' } },
    ],
    pagePos: [0, 0, -16],
    pageFromBoss: true,
    hazards: [{ pos: [0, 0, 10], size: [20, 0.5, 10], kind: 'ice' }],
    notes: ['Последовательность (B, 4). Часовня: скрытый рычаг (A) → тронный зал. Триада: 3 рычага (C). Страница — после всех трёх.'],
  },
  // ============ УРОВЕНЬ 8: Разлом Реальности ============
  {
    id: 8, name: 'Разлом Реальности', theme: 'final',
    sky: 0x1a0033, fog: 0x2a0044, fogDensity: 0.025, ambient: 0xaa88ff,
    groundColor: 0x2a1a3e,
    spawn: [0, 1, 24], portalPos: [0, 0, -24],
    bounds: 36,
    boxes: [
      floor(0, 0, 72, 72, 0x2a1a3e),
      // арена Коракса: 2 яруса
      floor(0, -10, 24, 20, 0x3a2a4e),
      floor(0, -10, 24, 20, 0x4a3a5e, 3.0),
      wall(-12, -10, 0.8, 6, 0.8, 0x555555), wall(12, -10, 0.8, 6, 0.8, 0x555555),
      wall(-6, -10, 0.8, 6, 0.8, 0x555555), wall(6, -10, 0.8, 6, 0.8, 0x555555),
      // трещины с лавой
      floor(-4, -10, 3, 1, 0xff4500, 0.1), floor(4, -10, 3, 1, 0xff4500, 0.1),
      // комната алтаря
      wall(-6, -24, 0.6, 4, 8, 0x777777), wall(6, -24, 0.6, 4, 8, 0x777777),
      wall(0, -28, 12, 4, 0.6, 0x777777),
      floor(0, -24, 12, 8, 0x666666),
      // алтарь
      floor(0, -26, 4, 2, 0xffd700, 1.0),
      ...stairs(-8, 0, 6, 'z', 0x555555),
      wall(0, -36, 72, 4, 1, 0x1a1a2e), wall(0, 36, 72, 4, 1, 0x1a1a2e),
      wall(-36, 0, 1, 4, 72, 0x1a1a2e), wall(36, 0, 1, 4, 72, 0x1a1a2e),
    ],
    levers: [],
    plates: [],
    doors: [{ id: 'd8-altar', pos: [0, 1.5, -20], size: [10, 3, 0.4] }],
    breakWalls: [],
    enemies: [
      { id: 'Ettin', pos: [-8, 0, -10] }, { id: 'CentaurArcher', pos: [8, 0, -10] },
      { id: 'Stalker', pos: [-6, 0, -8] }, { id: 'Ophidian', pos: [6, 0, -8] },
      { id: 'Revenant', pos: [-10, 0, -12] }, { id: 'Banshee', pos: [10, 0, -12] },
      { id: 'DarkBishop', pos: [0, 0, -14] },
    ],
    boss: { id: 'Korax', pos: [0, 0, -10], gateDoors: ['d8-altar'] },
    pickups: [
      { kind: 'find', pos: [0, 0, 10], data: { findId: 'portal-artifact', label: 'Артефакт Портала' } },
      { kind: 'find', pos: [0, 0, -24], data: { findId: 'crossbow-barrel', label: 'Ствол арбалета (Шквал)' } },
      { kind: 'potion', pos: [2, 0, 22], data: { potion: 'heal' } },
      { kind: 'health', pos: [0, 0, 6] },
      { kind: 'mana', pos: [2, 0, 6] },
    ],
    pagePos: [0, 0, -26],
    hazards: [{ pos: [-4, 0, -10], size: [3, 0.5, 1], kind: 'lava' }, { pos: [4, 0, -10], size: [3, 0.5, 1], kind: 'lava' }],
    notes: ['Финал: Коракс (3 фазы). Страница 8 уже в алтаре. 7 слотов-рун, drag-n-drop, выбор концовки.'],
  },
];


// ============ Обогащение уровней: пещеры, замки, мосты, подъёмы, покрытия ============

/** Пересекается ли прямоугольник с важными объектами и высокими боксами. */
function overlapsAny(def: LevelDef, x: number, z: number, w: number, d: number, pad = 1.5): boolean {
  for (const b of def.boxes) {
    if (b.size[1] < 0.7) continue; // полы и мостки не мешают
    if (Math.abs(x - b.pos[0]) < (w + b.size[0]) / 2 + pad && Math.abs(z - b.pos[2]) < (d + b.size[2]) / 2 + pad) return true;
  }
  const pts: [number, number, number][] = [
    def.spawn, def.portalPos, def.pagePos,
    ...def.levers.map((l) => l.pos),
    ...def.doors.map((dd) => dd.pos),
    ...def.pickups.map((p) => p.pos),
    ...def.enemies.map((e) => e.pos),
    ...(def.boss ? [def.boss.pos] : []),
  ];
  for (const p of pts) {
    if (Math.abs(x - p[0]) < w / 2 + 6 && Math.abs(z - p[2]) < d / 2 + 6) return true;
  }
  return false;
}

/** Ищем свободное место под постройку: сначала предпочтительные углы, потом по краям карты. */
function findSpot(def: LevelDef, w: number, d: number, preferred: [number, number][] = []): [number, number] | null {
  for (const [x, z] of preferred) if (!overlapsAny(def, x, z, w, d)) return [x, z];
  const r = def.bounds - Math.max(w, d) / 2 - 4;
  for (const x of [-r, r, 0, -r * 0.6, r * 0.6]) {
    for (const z of [-r, r, 0, -r * 0.6, r * 0.6]) {
      if (!overlapsAny(def, x, z, w, d)) return [x, z];
    }
  }
  return null;
}

interface Decoration {
  caves?: number;
  castles?: number;
  bridges?: number;
  rises?: number;
  wallColor: number;
  accent: number;
  bridgeColor: number;
}

const DECOR: Record<number, Decoration> = {
  1: { caves: 1, bridges: 1, wallColor: 0x6b6b5a, accent: 0x4a4a3a, bridgeColor: 0x6b4b2f },
  2: { caves: 1, bridges: 2, wallColor: 0x555a4a, accent: 0x3d4235, bridgeColor: 0x5c4033 },
  3: { caves: 2, rises: 1, wallColor: 0x6a6a6a, accent: 0x3a3a3a, bridgeColor: 0x4a4a4a },
  4: { castles: 1, rises: 1, wallColor: 0xb99a6a, accent: 0x8a7048, bridgeColor: 0x9a7a4a },
  5: { castles: 1, bridges: 1, wallColor: 0x6a6a72, accent: 0x4a4a52, bridgeColor: 0x55555c },
  6: { caves: 2, bridges: 1, wallColor: 0x4a4a4a, accent: 0x333333, bridgeColor: 0x4a3a2a },
  7: { caves: 1, bridges: 2, rises: 1, wallColor: 0xa8c8e0, accent: 0x7aa8c8, bridgeColor: 0x8ab0c8 },
  8: { caves: 2, bridges: 2, wallColor: 0x4a3a5a, accent: 0x2a1a3a, bridgeColor: 0x5a3a4a },
};

/** Покрытия земли по теме уровня. */
const THEME_ZONES: Record<string, ZoneKind[]> = {
  forest: ['grass', 'path', 'water'],
  swamp: ['swamp', 'path', 'moss'],
  bones: ['stone', 'path', 'bone'],
  desert: ['sand', 'road', 'pavement'],
  fortress: ['pavement', 'road', 'water'],
  dungeon: ['stone', 'pavement', 'water'],
  ice: ['ice', 'water', 'path'],
  final: ['rock', 'rust', 'road'],
};

function enrichLevels() {
  for (const def of LEVELS) {
    const deco = DECOR[def.id] || { wallColor: 0x666666, accent: 0x444444, bridgeColor: 0x5a4a3a } as Decoration;
    const b = def.bounds;
    const inner = b - 10;
    const extra: BoxDef[] = [];
    def.zones = def.zones || [];

    // 1. тропа/дорога от точки старта к порталу
    const [sx, , sz] = def.spawn;
    const midZ = sz / 2;
    const kind: ZoneKind = def.theme === 'desert' || def.theme === 'fortress' ? 'road' : 'path';
    if (Math.abs(sz) > 4) def.zones.push({ kind, rect: [(sx + def.portalPos[0]) / 2, midZ, 5, Math.abs(sz)] });

    // 2. большие пятна покрытия по теме уровня (под водой, травой, болотом)
    const themeZones = THEME_ZONES[def.theme] || ['dirt'];
    const patch = themeZones[0];
    def.zones.push({ kind: patch, rect: [-inner * 0.6, -inner * 0.6, 18, 14], y: 0.01 });
    def.zones.push({ kind: patch, rect: [inner * 0.6, inner * 0.6, 16, 16], y: 0.01 });
    if (themeZones[2]) def.zones.push({ kind: themeZones[2], rect: [inner * 0.55, -inner * 0.6, 16, 20], y: 0.01 });

    // 3. пещеры
    for (let i = 0; i < (deco.caves || 0); i++) {
      const w = 16;
      const d = 16;
      const spot = findSpot(def, w, d, [
        [-(b - 14), -(b - 16)], [b - 14, b - 16], [-(b - 14), b - 18], [b - 14, -(b - 16)],
      ]);
      if (!spot) break;
      extra.push(...cave(spot[0], spot[1], w, d, 6, deco.wallColor, deco.accent));
      // внутри пещеры — тёмный пол и что-то полезное
      def.zones.push({ kind: 'stone', rect: [spot[0], spot[1], w - 2, d - 2], y: 0.02 });
    }

    // 4. замок
    for (let i = 0; i < (deco.castles || 0); i++) {
      const w = 26;
      const d = 22;
      const spot = findSpot(def, w, d, [[b - 18, b - 16], [-(b - 18), -(b - 18)], [b - 18, -(b - 18)]]);
      if (!spot) break;
      extra.push(...castle(spot[0], spot[1], w, d, 7, deco.wallColor, deco.accent));
      def.zones.push({ kind: 'pavement', rect: [spot[0], spot[1], w - 4, d - 4], y: 0.02 });
    }

    // 5. мосты через воду
    for (let i = 0; i < (deco.bridges || 0); i++) {
      const axis: 'x' | 'z' = i % 2 === 0 ? 'z' : 'x';
      const len = 22;
      const width = 5;
      const spot = findSpot(def, axis === 'z' ? width + 4 : len, axis === 'z' ? len : width + 4, [
        [0, -(b - 12)], [0, b - 12], [-(b - 12), 0], [b - 12, 0],
      ]);
      if (!spot) break;
      extra.push(...bridge(spot[0], spot[1], len, width, deco.bridgeColor, axis));
      // вода под мостом
      def.zones.push({
        kind: def.theme === 'swamp' ? 'swamp' : 'water',
        rect: axis === 'z' ? [spot[0], spot[1], 12, len + 6] : [spot[0], spot[1], len + 6, 12],
        y: 0.015,
        hazard: def.theme === 'swamp', // болото под мостом травит
      });
    }

    // 6. подъёмы на площадку (верхний «карман» уровня)
    for (let i = 0; i < (deco.rises || 0); i++) {
      const spot = findSpot(def, 12, 14, [[-(b - 16), 0], [b - 16, 0]]);
      if (!spot) break;
      extra.push(...rise(spot[0], spot[1], 9, 9, 3.2, deco.wallColor, deco.accent));
      // наверху — аптечка, чтобы подъём был осмысленным
      def.pickups.push({ kind: 'health', pos: [spot[0], 3.2 + 0.3, spot[1]] });
    }

    def.boxes = [...def.boxes, ...extra];

    // 7. опасности на воде: болото травит, вода замедляет
    for (const z of def.zones) {
      if (z.hazard) {
        def.hazards = [...(def.hazards || []), {
          pos: [z.rect[0], 0, z.rect[1]] as [number, number, number],
          size: [z.rect[2], 0.5, z.rect[3]] as [number, number, number],
          kind: 'poison' as const,
        }];
      }
    }

    // 8. сложность: по паре дополнительных врагов на уровень
    const extraTypes = [...new Set(def.enemies.map((e) => e.id))];
    if (extraTypes.length) {
      for (let i = 0; i < 2; i++) {
        const spot = findSpot(def, 6, 6, [[-(b - 12), -6], [b - 12, 6], [-6, -(b - 14)], [6, b - 14]]);
        if (!spot) break;
        const type = extraTypes[(i + def.id) % extraTypes.length];
        def.enemies.push({ id: type, pos: [spot[0], 0, spot[1]] });
      }
    }
  }
}

enrichLevels();

export function getLevel(id: number): LevelDef {
  return LEVELS.find((l) => l.id === id) || LEVELS[0];
}
