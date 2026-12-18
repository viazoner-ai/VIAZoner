// Типы и данные VIAZoner: бестиарий, оружие, головоломки
import * as THREE from 'three';

export type MagicType = 'fire' | 'ice' | 'lightning' | 'acid' | 'physical' | 'holy' | 'dark';
export type PuzzleType = 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G';
export type PortalState = 'dormant' | 'lit' | 'open';

export interface EnemyDef {
  id: string;
  name: string;
  hp: number;
  damage: number;
  speed: number;
  range: number; // дистанция атаки
  flying?: boolean;
  ranged?: boolean;
  projectileType?: MagicType;
  projectileSpeed?: number;
  weakness?: MagicType;
  scale?: number;
  color: number;
  levels: number[];
  /** как монстр атакует — от этого зависит его анимация */
  attack?: AttackKind;
}

/** Манера атаки: замах рукой, прыжок-укус, колдовство, удар всем телом. */
export type AttackKind = 'swing' | 'bite' | 'cast' | 'slam';

export const BESTIARY: Record<string, EnemyDef> = {
  Stalker: { id: 'Stalker', name: 'Сталкер', hp: 30, damage: 8, speed: 4.4, range: 1.8, weakness: 'fire', color: 0x4a7c2e, levels: [1, 2, 3, 8], attack: 'bite' },
  Ettin: { id: 'Ettin', name: 'Эттин', hp: 80, damage: 15, speed: 2.4, range: 2.4, weakness: 'ice', color: 0x8a6d3b, levels: [1, 2, 8], scale: 1.5 , attack: 'swing' },
  CentaurArcher: { id: 'CentaurArcher', name: 'Кентавр-лучник', hp: 40, damage: 8, speed: 3.6, range: 10, ranged: true, projectileType: 'physical', projectileSpeed: 18, weakness: 'lightning', color: 0xa0522d, levels: [2, 8], attack: 'cast' },
  CentaurSwordsman: { id: 'CentaurSwordsman', name: 'Кентавр-мечник', hp: 50, damage: 15, speed: 4.0, range: 2.0, weakness: 'acid', color: 0x6b4a2f, levels: [3, 5, 8], attack: 'swing' },
  Ophidian: { id: 'Ophidian', name: 'Офидиан', hp: 35, damage: 10, speed: 3.0, range: 9, ranged: true, projectileType: 'acid', projectileSpeed: 14, weakness: 'fire', color: 0x2e8b57, levels: [2, 4, 8], attack: 'cast' },
  Slaughtaur: { id: 'Slaughtaur', name: 'Слаутавр', hp: 60, damage: 10, speed: 3.2, range: 11, ranged: true, projectileType: 'physical', projectileSpeed: 20, weakness: 'ice', color: 0x708090, levels: [4, 8], attack: 'cast' },
  Golem: { id: 'Golem', name: 'Голем', hp: 120, damage: 25, speed: 1.8, range: 2.6, weakness: 'acid', color: 0x696969, levels: [4, 5, 6, 8], scale: 1.8 , attack: 'slam' },
  Revenant: { id: 'Revenant', name: 'Ревенант', hp: 70, damage: 15, speed: 3.5, range: 2.0, weakness: 'lightning', color: 0xd3d3d3, levels: [5, 6, 8], attack: 'swing' },
  Banshee: { id: 'Banshee', name: 'Банши', hp: 50, damage: 10, speed: 3.7, range: 8, flying: true, ranged: true, projectileType: 'dark', projectileSpeed: 12, weakness: 'fire', color: 0x9370db, levels: [3, 6, 7, 8], attack: 'cast' },
  Afrit: { id: 'Afrit', name: 'Африт', hp: 60, damage: 12, speed: 3.5, range: 10, flying: true, ranged: true, projectileType: 'fire', projectileSpeed: 13, weakness: 'ice', color: 0xff4500, levels: [3, 4, 8], attack: 'cast' },
  DarkBishop: { id: 'DarkBishop', name: 'Тёмный епископ', hp: 90, damage: 20, speed: 3.0, range: 11, flying: true, ranged: true, projectileType: 'dark', projectileSpeed: 15, weakness: 'holy', color: 0x2f1b4e, levels: [5, 6, 7, 8], attack: 'cast' },
  Wendigo: { id: 'Wendigo', name: 'Вендиго', hp: 60, damage: 12, speed: 3.8, range: 9, ranged: true, projectileType: 'ice', projectileSpeed: 14, weakness: 'fire', color: 0xadd8e6, levels: [7, 8], attack: 'bite' },
  ChaosSerpent: { id: 'ChaosSerpent', name: 'Хаос-змей', hp: 100, damage: 15, speed: 3.4, range: 10, ranged: true, projectileType: 'fire', projectileSpeed: 16, weakness: 'lightning', color: 0x8b0000, levels: [6, 8], attack: 'bite' },
  Reiver: { id: 'Reiver', name: 'Рейвер', hp: 55, damage: 12, speed: 3.6, range: 2.0, weakness: 'fire', color: 0x4a4a6a, levels: [3, 7], attack: 'swing' },
};

export interface BossDef {
  id: string;
  name: string;
  hp: number;
  level: number;
  guards: string; // что защищает
  mechanic: string;
}

export const BOSSES: Record<string, BossDef> = {
  Maulotaur: { id: 'Maulotaur', name: 'Маулотавр', hp: 150, level: 2, guards: 'Страницу 2', mechanic: 'Рывок с огненным следом; арена открывается после рычагов' },
  DeathWyvern: { id: 'DeathWyvern', name: 'Виверна', hp: 200, level: 4, guards: 'Страницу 4', mechanic: 'Полёт по кругу, слабое место — грудь/крылья' },
  IronLich: { id: 'IronLich', name: 'Железный лич', hp: 250, level: 5, guards: 'Доступ к сокровищнице (страница 5)', mechanic: 'Телепорт, призыв скелетов; дверь заблокирована до смерти' },
  Heresiarch: { id: 'Heresiarch', name: 'Хересиарх', hp: 300, level: 6, guards: 'Страницу 6', mechanic: 'Метеоры, телепорт, тёмный щит (снять 3 попаданиями)' },
  TriadMage: { id: 'TriadMage', name: 'Триада магов', hp: 600, level: 7, guards: 'Страницу 7 + 3 рычага', mechanic: 'Связаны щитом; убивать по одному (Традуктус → Зедек → Менелкир)' },
  Korax: { id: 'Korax', name: 'Коракс', hp: 500, level: 8, guards: 'Страницу 8 (в алтаре)', mechanic: '3 фазы: шестистволка → волны врагов → телепорт + все типы снарядов' },
};

export type WeaponId = 'fists' | 'staff' | 'slingshot' | 'crossbow' | 'firebook' | 'acidwand' | 'icesphere' | 'artifact';

export interface WeaponStage {
  name: string;
  damage: number;
  manaCost: number;
  cooldown: number; // сек
  projectileSpeed: number;
  type: MagicType;
  aoe?: number;
  dot?: number; // урон/сек
  dotTime?: number;
  freeze?: number; // сек
  chain?: number;
  count?: number; // снарядов
  rate?: number; // выстр/сек для пулемёта
}

export interface WeaponDef {
  id: WeaponId;
  name: string;
  stages: WeaponStage[];
  unlock: string; // описание разблокировки
}

export const WEAPONS: Record<WeaponId, WeaponDef> = {
  fists: {
    id: 'fists', name: 'Перчатки',
    stages: [
      { name: 'Голые руки', damage: 6, manaCost: 0, cooldown: 0.35, projectileSpeed: 0, type: 'physical' },
      { name: 'Кожаные с металлом', damage: 11, manaCost: 0, cooldown: 0.32, projectileSpeed: 0, type: 'physical' },
      { name: 'Магические', damage: 17, manaCost: 1, cooldown: 0.3, projectileSpeed: 0, type: 'lightning' },
      { name: 'Огненный плевок', damage: 14, manaCost: 4, cooldown: 0.5, projectileSpeed: 22, type: 'fire', aoe: 2, dot: 5, dotTime: 3 },
    ],
    unlock: 'Стадия 2 — после Маулотавра; 3 — 20 убийств в ближнем бою; 4 — босс без другого оружия + рунный камень (ур.7)',
  },
  staff: {
    id: 'staff', name: 'Посох',
    stages: [
      { name: 'Палка', damage: 10, manaCost: 0, cooldown: 0.45, projectileSpeed: 0, type: 'physical' },
      { name: 'Жезл Искр', damage: 6, manaCost: 2, cooldown: 0.4, projectileSpeed: 24, type: 'lightning' },
      { name: 'Эфирные шары', damage: 20, manaCost: 6, cooldown: 0.7, projectileSpeed: 20, type: 'dark', aoe: 2.5 },
      { name: 'Посох Бури', damage: 16, manaCost: 8, cooldown: 0.6, projectileSpeed: 26, type: 'lightning', chain: 3 },
    ],
    unlock: 'Стадия 3 — 30 убийств из жезла + эфирный кристалл (ур.5); 4 — находка на ур.7',
  },
  slingshot: {
    id: 'slingshot', name: 'Рогатка',
    stages: [
      { name: 'Обычная', damage: 5, manaCost: 0, cooldown: 0.5, projectileSpeed: 28, type: 'physical' },
      { name: 'Магические заряды', damage: 11, manaCost: 1, cooldown: 0.45, projectileSpeed: 30, type: 'lightning' },
      { name: 'Магические заряды', damage: 11, manaCost: 1, cooldown: 0.45, projectileSpeed: 30, type: 'lightning' },
      { name: 'Разрывные заряды', damage: 25, manaCost: 3, cooldown: 0.8, projectileSpeed: 26, type: 'fire', aoe: 3 },
    ],
    unlock: 'Стадия 2 — магический кристалл (ур.3); 4 — 10 попаданий в слабую точку + нестабильный кристалл (ур.6)',
  },
  crossbow: {
    id: 'crossbow', name: 'Арбалет',
    stages: [
      { name: 'Ручной', damage: 18, manaCost: 0, cooldown: 1.5, projectileSpeed: 40, type: 'physical' },
      { name: 'Многозарядный', damage: 8, manaCost: 0, cooldown: 0.5, projectileSpeed: 42, type: 'physical', count: 8 },
      { name: 'Пулемёт', damage: 20, manaCost: 2, cooldown: 0.25, projectileSpeed: 44, type: 'lightning' },
      { name: 'Кислотные стрелы', damage: 15, manaCost: 2, cooldown: 0.6, projectileSpeed: 40, type: 'acid', dot: 5, dotTime: 5 },
    ],
    unlock: 'Стадия 2 — магазин (ур.4); 3 — механизм (ур.6); 4 — 15 убийств из арбалета + кислотный наконечник (ур.7)',
  },
  firebook: {
    id: 'firebook', name: 'Книга Огня',
    stages: [
      { name: '—', damage: 0, manaCost: 0, cooldown: 0, projectileSpeed: 0, type: 'fire' },
      { name: '—', damage: 0, manaCost: 0, cooldown: 0, projectileSpeed: 0, type: 'fire' },
      { name: 'Файерболы', damage: 25, manaCost: 10, cooldown: 1.0, projectileSpeed: 22, type: 'fire', aoe: 3 },
      { name: 'Файерболы', damage: 25, manaCost: 10, cooldown: 1.0, projectileSpeed: 22, type: 'fire', aoe: 3 },
    ],
    unlock: 'Находка на ур.5 (сокровищница)',
  },
  acidwand: {
    id: 'acidwand', name: 'Жезл Кислоты',
    stages: [
      { name: '—', damage: 0, manaCost: 0, cooldown: 0, projectileSpeed: 0, type: 'acid' },
      { name: '—', damage: 0, manaCost: 0, cooldown: 0, projectileSpeed: 0, type: 'acid' },
      { name: 'Лужа кислоты', damage: 8, manaCost: 8, cooldown: 0.9, projectileSpeed: 18, type: 'acid', dot: 5, dotTime: 5, aoe: 2 },
      { name: 'Лужа кислоты', damage: 8, manaCost: 8, cooldown: 0.9, projectileSpeed: 18, type: 'acid', dot: 5, dotTime: 5, aoe: 2 },
    ],
    unlock: 'Находка на ур.6 (склад)',
  },
  icesphere: {
    id: 'icesphere', name: 'Сфера Льда',
    stages: [
      { name: '—', damage: 0, manaCost: 0, cooldown: 0, projectileSpeed: 0, type: 'ice' },
      { name: 'Заморозка', damage: 15, manaCost: 12, cooldown: 1.2, projectileSpeed: 24, type: 'ice', freeze: 3 },
      { name: 'Заморозка', damage: 15, manaCost: 12, cooldown: 1.2, projectileSpeed: 24, type: 'ice', freeze: 3 },
      { name: 'Заморозка', damage: 15, manaCost: 12, cooldown: 1.2, projectileSpeed: 24, type: 'ice', freeze: 3 },
    ],
    unlock: 'Находка на ур.3 (склеп)',
  },
  artifact: {
    id: 'artifact', name: 'Артефакт Портала',
    stages: [
      { name: '—', damage: 0, manaCost: 0, cooldown: 0, projectileSpeed: 0, type: 'dark' },
      { name: '—', damage: 0, manaCost: 0, cooldown: 0, projectileSpeed: 0, type: 'dark' },
      { name: 'Телепорт врагов / залп', damage: 40, manaCost: 30, cooldown: 2.0, projectileSpeed: 30, type: 'dark', aoe: 4 },
      { name: 'Телепорт врагов / залп', damage: 40, manaCost: 30, cooldown: 2.0, projectileSpeed: 30, type: 'dark', aoe: 4 },
    ],
    unlock: 'Находка на ур.8 (комната перед ареной)',
  },
};

export type PotionId = 'heal' | 'acid' | 'firebomb' | 'antidote' | 'speed' | 'invis' | 'holy';

export const POTIONS: Record<PotionId, { name: string; desc: string }> = {
  heal: { name: 'Лечение', desc: '+40 HP' },
  acid: { name: 'Кислота', desc: 'Бросить — DOT 5/сек' },
  firebomb: { name: 'Огненная бомба', desc: 'AoE 25 урона' },
  antidote: { name: 'Антидот', desc: 'Снять яд/поджог' },
  speed: { name: 'Ускорение', desc: '+50% скорости 10 сек' },
  invis: { name: 'Невидимость', desc: 'Враги не видят 8 сек' },
  holy: { name: 'Святая вода', desc: 'Урон по нечисти 30' },
};

export interface PlayerStats {
  hp: number;
  maxHp: number;
  mana: number;
  maxMana: number;
  level: number; // 1..8
  pages: boolean[]; // 8
  leversDone: number;
  leversTotal: number;
  weapons: Record<WeaponId, number>; // стадия 1..4 (0 = нет)
  currentWeapon: WeaponId;
  potions: PotionId[]; // слоты
  potionCounts: Record<PotionId, number>;
  counters: {
    meleeKills: number;
    staffKills: number;
    crossbowKills: number;
    headshots: number;
    bossNoOtherWeapon: boolean;
    bossNoOtherWeaponCount: number;
  };
  finds: string[]; // найденные предметы
  bossKills: string[];
  ending?: 'home' | 'stay';
}

export function defaultStats(): PlayerStats {
  return {
    hp: 100, maxHp: 100, mana: 100, maxMana: 100,
    level: 1,
    pages: [false, false, false, false, false, false, false, false],
    leversDone: 0, leversTotal: 2,
    weapons: { fists: 1, staff: 1, slingshot: 1, crossbow: 0, firebook: 0, acidwand: 0, icesphere: 0, artifact: 0 },
    currentWeapon: 'slingshot',
    potions: ['heal', 'heal', 'firebomb', 'antidote'],
    potionCounts: { heal: 2, acid: 0, firebomb: 1, antidote: 1, speed: 0, invis: 0, holy: 0 },
    counters: { meleeKills: 0, staffKills: 0, crossbowKills: 0, headshots: 0, bossNoOtherWeapon: false, bossNoOtherWeaponCount: 0 },
    finds: [],
    bossKills: [],
  };
}

export const WEAPON_ORDER: WeaponId[] = ['fists', 'staff', 'slingshot', 'crossbow', 'firebook', 'acidwand', 'icesphere', 'artifact'];

export function magicColor(t: MagicType): number {
  switch (t) {
    case 'fire': return 0xff4500;
    case 'ice': return 0x00bfff;
    case 'lightning': return 0xffe600;
    case 'acid': return 0x7fff00;
    case 'holy': return 0xfffacd;
    case 'dark': return 0x9400d3;
    default: return 0xffffff;
  }
}
