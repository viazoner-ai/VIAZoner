// Оружие: 8 стволов, стадии, достижения и находки
import * as THREE from 'three';
import { WEAPONS, type WeaponId, type PlayerStats, type MagicType } from '../game/types';

export function getStage(stats: PlayerStats, id: WeaponId): number {
  return stats.weapons[id] || 0;
}

export function getStageDef(stats: PlayerStats, id: WeaponId) {
  const st = getStage(stats, id);
  if (st <= 0) return null;
  return WEAPONS[id].stages[Math.min(st - 1, 3)];
}

export function canUse(stats: PlayerStats, id: WeaponId): boolean {
  return getStage(stats, id) > 0;
}

export function checkAchievements(stats: PlayerStats): string[] {
  const msgs: string[] = [];
  const w = stats.weapons;
  const c = stats.counters;
  // Перчатки стадия 3: 20 убийств в ближнем бою
  if (w.fists === 2 && c.meleeKills >= 20) { w.fists = 3; msgs.push('Перчатки: Магические (20 убийств в ближнем бою)'); }
  // Посох стадия 3: 30 убийств из жезла + эфирный кристалл
  if (w.staff === 2 && c.staffKills >= 30 && stats.finds.includes('ethereal-crystal')) { w.staff = 3; msgs.push('Посох: Эфирные шары'); }
  // Рогатка стадия 4: 10 попаданий в слабую точку + нестабильный кристалл
  if (w.slingshot === 2 && c.headshots >= 10 && stats.finds.includes('unstable-crystal')) { w.slingshot = 4; msgs.push('Рогатка: Разрывные заряды'); }
  // Арбалет стадия 4: 15 убийств + кислотный наконечник
  if (w.crossbow === 3 && c.crossbowKills >= 15 && stats.finds.includes('acid-tip')) { w.crossbow = 4; msgs.push('Арбалет: Кислотные стрелы'); }
  // Перчатки стадия 4: босс без другого оружия + рунный камень
  if (w.fists === 3 && c.bossNoOtherWeapon && stats.finds.includes('rune-stone')) { w.fists = 4; msgs.push('Перчатки: Огненный плевок'); }
  return msgs;
}

export function applyFind(stats: PlayerStats, findId: string): string | null {
  if (stats.finds.includes(findId)) return null;
  stats.finds.push(findId);
  const w = stats.weapons;
  switch (findId) {
    case 'slingshot-start': if (w.slingshot === 0) { w.slingshot = 1; return 'Рогатка'; } break;
    case 'crossbow': if (w.crossbow === 0) { w.crossbow = 1; return 'Ручной арбалет'; } break;
    case 'leather-gloves': if (w.fists === 1) { w.fists = 2; return 'Кожаные перчатки с металлом'; } break;
    case 'magic-crystal': if (w.slingshot === 1) { w.slingshot = 2; return 'Рогатка: Магические заряды'; } break;
    case 'ice-sphere': if (w.icesphere === 0) { w.icesphere = 2; return 'Сфера Льда'; } break;
    case 'magazine': if (w.crossbow === 1) { w.crossbow = 2; return 'Арбалет: Многозарядный'; } break;
    case 'firebook': if (w.firebook === 0) { w.firebook = 3; return 'Книга Огня'; } break;
    case 'lightning-rod': if (w.staff === 1) { w.staff = 2; return 'Жезл Искр'; } break;
    case 'ethereal-crystal': return 'Эфирный кристалл (для Посоха)';
    case 'acid-wand': if (w.acidwand === 0) { w.acidwand = 3; return 'Жезл Кислоты'; } break;
    case 'crossbow-mechanism': if (w.crossbow === 2) { w.crossbow = 3; return 'Арбалет: Пулемёт'; } break;
    case 'unstable-crystal': return 'Нестабильный кристалл (для Рогатки)';
    case 'storm-staff': if (w.staff === 3) { w.staff = 4; return 'Посох Бури'; } else if (w.staff < 4) { w.staff = 4; return 'Посох Бури'; } break;
    case 'rune-stone': return 'Рунный камень (для Перчаток)';
    case 'acid-tip': return 'Кислотный наконечник (для Арбалета)';
    case 'portal-artifact': if (w.artifact === 0) { w.artifact = 3; return 'Артефакт Портала'; } break;
    case 'crossbow-barrel': if (w.crossbow === 3) { /* Шквал — косметика */ return 'Арбалет: Шквал'; } break;
  }
  return findId;
}

export function weaponTypeForCrystal(id: WeaponId, stage: number): MagicType {
  const def = WEAPONS[id].stages[Math.min(stage - 1, 3)];
  return def.type;
}
