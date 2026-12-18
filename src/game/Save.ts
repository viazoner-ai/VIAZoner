import type { PlayerStats } from './types';
import { defaultStats } from './types';

const KEY = 'viazoner-save-v1';

export function saveGame(s: PlayerStats) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...s, savedAt: Date.now() }));
  } catch { /* ignore */ }
}

export function loadGame(): PlayerStats | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const base = defaultStats();
    return { ...base, ...parsed, counters: { ...base.counters, ...(parsed.counters || {}) }, weapons: { ...base.weapons, ...(parsed.weapons || {}) } };
  } catch { return null; }
}

export function hasSave(): boolean {
  return !!localStorage.getItem(KEY);
}

export function clearSave() {
  localStorage.removeItem(KEY);
}
