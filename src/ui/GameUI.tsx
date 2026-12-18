import React, { useState } from 'react';
import type { HUDState } from '../game/Game';
import { WEAPONS, WEAPON_ORDER, POTIONS, BESTIARY, BOSSES, type PotionId } from '../game/types';
import { ru } from '../i18n/ru';

export function HUD({ h }: { h: HUDState }) {
  const hpPct = Math.max(0, (h.hp / h.maxHp) * 100);
  const manaPct = Math.max(0, (h.mana / h.maxMana) * 100);
  return (
    <div className="pointer-events-none absolute inset-0 z-10 select-none">
      {/* прицел */}
      <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
        <div className="w-1.5 h-1.5 rounded-full bg-white/80 shadow" />
      </div>
      {/* верх: уровень, рычаги, страницы */}
      <div className="absolute top-3 left-3 right-3 flex items-start justify-between gap-3">
        <div className="bg-black/60 backdrop-blur rounded-xl px-3 py-2 text-white text-sm">
          <div className="font-bold">{h.level}. {h.levelName}</div>
          <div className="text-xs opacity-80">Рычаги: {h.leversDone}/{h.leversTotal} · Страницы: {h.pageCount}/8 · Убийств: {h.kills}</div>
          <div className="flex gap-1 mt-1">
            {h.pages.map((p, i) => (
              <span key={i} className={`w-5 h-6 rounded-sm border text-[10px] flex items-center justify-center ${p ? 'bg-amber-200 text-amber-900 border-amber-300' : 'bg-white/10 text-white/40 border-white/20'}`}>{i + 1}</span>
            ))}
          </div>
        </div>
        {/* босс */}
        {h.boss && (
          <div className="flex-1 max-w-md mx-auto bg-black/60 backdrop-blur rounded-xl px-3 py-2">
            <div className="text-white text-sm font-bold text-center">{h.boss.name}</div>
            <div className="h-3 bg-white/20 rounded-full overflow-hidden mt-1">
              <div className="h-full bg-red-500 transition-all" style={{ width: `${Math.max(0, (h.boss.hp / h.boss.maxHp) * 100)}%` }} />
            </div>
          </div>
        )}
        <div className="bg-black/60 backdrop-blur rounded-xl px-3 py-2 text-white text-xs w-44">
          <div className="font-bold text-sm">{WEAPONS[h.weapon].name} · ст. {h.weaponStage}</div>
          <div className="opacity-80">{h.weaponName}</div>
          <div className="flex gap-1 mt-1">
            {WEAPON_ORDER.map((id) => (
              <span key={id} className={`px-1.5 py-0.5 rounded text-[10px] ${id === h.weapon ? 'bg-amber-400 text-black font-bold' : 'bg-white/15 text-white/70'}`}>{id.slice(0, 2)}</span>
            ))}
          </div>
        </div>
      </div>
      {/* низ: HP/мана/зелья */}
      <div className="absolute bottom-3 left-3 right-3 flex items-end justify-between gap-3">
        <div className="bg-black/60 backdrop-blur rounded-xl px-3 py-2 w-64">
          <div className="flex justify-between text-white text-xs font-bold"><span>HP {h.hp}/{h.maxHp}</span><span>Мана {h.mana}/{h.maxMana}</span></div>
          <div className="h-3 bg-white/20 rounded-full overflow-hidden mt-1"><div className="h-full bg-red-500" style={{ width: `${hpPct}%` }} /></div>
          <div className="h-2 bg-white/20 rounded-full overflow-hidden mt-1"><div className="h-full bg-blue-400" style={{ width: `${manaPct}%` }} /></div>
          <div className="flex gap-1 mt-2">
            {h.potions.map((p, i) => (
              <span key={i} className="bg-white/15 text-white text-[11px] px-2 py-1 rounded">{POTIONS[p].name} ×{h.potionCounts[p] || 0}</span>
            ))}
          </div>
        </div>
        <div className="text-center">
          {h.interact && <div className="bg-amber-400 text-black font-bold px-4 py-2 rounded-xl text-sm shadow-lg">{h.interact}</div>}
          {h.message && <div className="bg-black/70 text-white px-4 py-2 rounded-xl text-sm mt-2 max-w-md">{h.message}</div>}
        </div>
        <div className="bg-black/50 text-white/70 text-[11px] rounded-xl px-3 py-2 text-right">
          WASD · ЛКМ · E · Q · 1–8<br />B — книга · Esc — пауза
        </div>
      </div>
      {!h.locked && !h.paused && !h.dead && (
        <div className="absolute bottom-24 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-black/70 px-4 py-2 text-xs text-amber-200 border border-amber-500/40">
          Клик по экрану — захватить мышку (обзор и стрельба)
        </div>
      )}
    </div>
  );
}

export function MainMenu({ hasSave, onStart, onContinue, onNew }: { hasSave: boolean; onStart: () => void; onContinue: () => void; onNew: () => void }) {
  const [tab, setTab] = useState<'play' | 'bestiary' | 'weapons'>('play');
  return (
    <div className="absolute inset-0 z-20 bg-gradient-to-b from-stone-950/95 via-stone-900/90 to-stone-950/95 flex items-center justify-center p-4 overflow-auto">
      <div className="max-w-3xl w-full">
        <div className="text-center mb-6">
          <div className="text-amber-400 font-display text-4xl md:text-5xl font-bold tracking-tight">VIAZoner</div>
          <div className="text-stone-300 mt-2">Книга Возвращения · 8 уровней · хабы Hexen · боссы · головоломки A–G</div>
          <div className="text-stone-500 text-sm mt-1">{ru.controlsText}</div>
        </div>
        <div className="flex gap-2 justify-center mb-4">
          {(['play', 'bestiary', 'weapons'] as const).map((t) => (
            <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 rounded-xl font-semibold text-sm ${tab === t ? 'bg-amber-500 text-black' : 'bg-white/10 text-white'}`}>
              {t === 'play' ? 'Игра' : t === 'bestiary' ? 'Бестиарий' : 'Оружие'}
            </button>
          ))}
        </div>
        {tab === 'play' && (
          <div className="bg-white/10 backdrop-blur rounded-2xl p-5 text-white">
            <div className="grid gap-2">
              {hasSave && <button onClick={onContinue} className="bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-3 rounded-xl">Продолжить</button>}
              <button onClick={onNew} className="bg-amber-500 hover:bg-amber-400 text-black font-bold py-3 rounded-xl">{hasSave ? 'Новая игра' : 'Начать игру'}</button>
              <div className="text-sm text-stone-300 mt-2 leading-relaxed">
                Каждый уровень — мини-хаб: центральный портал + спицы. Портал открывается после всех рычагов <b>и</b> страницы.
                Без страницы портал загорается, но выбрасывает игрока. Боссы защищают страницы и проходы.
                Уровни: {ru.levelNames.join(' · ')}.
              </div>
            </div>
          </div>
        )}
        {tab === 'bestiary' && (
          <div className="bg-white/10 backdrop-blur rounded-2xl p-5 text-white max-h-[50vh] overflow-auto">
            <div className="grid md:grid-cols-2 gap-2 text-sm">
              {Object.values(BESTIARY).map((e) => (
                <div key={e.id} className="bg-white/5 rounded-xl p-3">
                  <div className="font-bold">{e.name} <span className="text-stone-400 font-normal">HP {e.hp} · урон {e.damage}</span></div>
                  <div className="text-stone-300 text-xs">Слабость: {e.weakness} · Уровни: {e.levels.join(', ')}</div>
                </div>
              ))}
              {Object.values(BOSSES).map((b) => (
                <div key={b.id} className="bg-red-500/20 border border-red-400/40 rounded-xl p-3">
                  <div className="font-bold text-red-200">{b.name} <span className="font-normal">HP {b.hp} · ур. {b.level}</span></div>
                  <div className="text-stone-300 text-xs">Защищает: {b.guards} · {b.mechanic}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        {tab === 'weapons' && (
          <div className="bg-white/10 backdrop-blur rounded-2xl p-5 text-white max-h-[50vh] overflow-auto">
            <div className="grid gap-2 text-sm">
              {Object.values(WEAPONS).map((w) => (
                <div key={w.id} className="bg-white/5 rounded-xl p-3">
                  <div className="font-bold">{w.name}</div>
                  <div className="text-xs text-stone-300">{w.stages.map((s, i) => `${i + 1}. ${s.name} (${s.damage})`).join(' → ')}</div>
                  <div className="text-xs text-amber-300">{w.unlock}</div>
                </div>
              ))}
              <div className="text-xs text-stone-300">Зелья (4 слота, 5-й после страницы 7): {Object.values(POTIONS).map((p) => p.name).join(', ')}</div>
            </div>
          </div>
        )}
        <div className="text-center mt-4">
          <a href="./" className="text-stone-400 text-sm underline">← На volonter.by</a>
        </div>
      </div>
    </div>
  );
}

export function PauseMenu({ onResume, onRestart, onMenu }: { onResume: () => void; onRestart: () => void; onMenu: () => void }) {
  return (
    <div
      className="absolute inset-0 z-20 bg-black/70 backdrop-blur flex items-center justify-center p-4"
      onClick={(e) => { if (e.target === e.currentTarget) onResume(); }}
    >
      <div className="bg-stone-900 border border-stone-700 rounded-2xl p-6 w-full max-w-sm text-white text-center">
        <div className="font-display text-2xl font-bold mb-1">Пауза</div>
        <div className="text-xs text-stone-400 mb-4">Клик мимо окна или кнопка — продолжить</div>
        <div className="grid gap-2">
          <button onClick={onResume} className="bg-amber-500 text-black font-bold py-3 rounded-xl">Продолжить</button>
          <button onClick={onRestart} className="bg-white/10 py-3 rounded-xl">Заново уровень</button>
          <button onClick={onMenu} className="bg-white/10 py-3 rounded-xl">В меню</button>
          <a href="./" className="bg-white/5 text-stone-300 py-2.5 rounded-xl text-sm">← Выйти на volonter.by</a>
        </div>
      </div>
    </div>
  );
}

export function BookUI({ pages, onClose }: { pages: boolean[]; onClose: () => void }) {
  return (
    <div className="absolute inset-0 z-20 bg-black/80 backdrop-blur flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-amber-50 rounded-2xl p-6 w-full max-w-lg text-stone-900" onClick={(e) => e.stopPropagation()}>
        <div className="font-display text-xl font-bold mb-3">Книга Возвращения</div>
        <div className="grid grid-cols-4 gap-2">
          {pages.map((p, i) => (
            <div key={i} className={`rounded-xl border-2 p-3 text-center ${p ? 'bg-amber-200 border-amber-400' : 'bg-stone-100 border-stone-300 opacity-50'}`}>
              <div className="font-bold text-sm">{ru.pageNames[i]}</div>
              <div className="text-xs">{p ? 'Найдена' : 'Не найдена'}</div>
            </div>
          ))}
        </div>
        <div className="text-sm text-stone-600 mt-3">Соберите все 8 страниц и вставьте в алтарь на уровне 8.</div>
        <button onClick={onClose} className="mt-4 w-full bg-stone-900 text-white py-3 rounded-xl font-bold">Закрыть (B)</button>
      </div>
    </div>
  );
}

export function AltarUI({ pages, onClose, onComplete }: { pages: boolean[]; onClose: () => void; onComplete: () => void }) {
  // 7 слотов: лес, болото, кости, пустыня, крепость, подземелье, лёд
  // страницы 1..7 соответствуют слотам 0..6
  const [slots, setSlots] = useState<(number | null)[]>([null, null, null, null, null, null, null]);
  const [drag, setDrag] = useState<number | null>(null);
  const collected = pages.slice(0, 7).map((p, i) => (p ? i : null)).filter((x): x is number => x !== null);

  const drop = (slot: number) => {
    if (drag === null) return;
    const next = [...slots];
    // убрать из другого слота
    const prev = next.indexOf(drag);
    if (prev >= 0) next[prev] = null;
    next[slot] = drag;
    setSlots(next);
    setDrag(null);
  };

  const correct = slots.every((s, i) => s === i);
  const filled = slots.every((s) => s !== null);

  return (
    <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur flex items-center justify-center p-4">
      <div className="bg-stone-900 border border-amber-500/40 rounded-2xl p-6 w-full max-w-2xl text-white">
        <div className="font-display text-2xl font-bold text-center">{ru.altarTitle}</div>
        <div className="text-stone-300 text-sm text-center mt-1">{ru.altarHint}</div>
        <div className="grid md:grid-cols-2 gap-4 mt-4">
          <div>
            <div className="font-bold text-sm mb-2">Страницы (перетащите)</div>
            <div className="flex flex-wrap gap-2">
              {collected.map((p) => (
                <div
                  key={p}
                  draggable
                  onDragStart={() => setDrag(p)}
                  onClick={() => setDrag(drag === p ? null : p)}
                  className={`px-3 py-2 rounded-xl font-bold text-sm cursor-grab border-2 ${drag === p ? 'bg-amber-500 text-black border-white ring-2 ring-white/50' : 'bg-amber-200 text-amber-900 border-amber-400'}`}
                >
                  {ru.pageNames[p]}
                </div>
              ))}
              <div className="text-[11px] text-stone-400 w-full">Перетащите страницу в слот или нажмите на страницу, затем на слот.</div>
              {collected.length === 0 && <div className="text-stone-400 text-sm">Нет страниц</div>}
            </div>
            <div className="text-xs text-stone-400 mt-2">Фрески: лес→лес, болото→болото, кости→кости, пустыня→пустыня, крепость→крепость, подземелье→подземелье, лёд→лёд.</div>
          </div>
          <div>
            <div className="font-bold text-sm mb-2">Рунные слоты</div>
            <div className="grid grid-cols-4 gap-2">
              {slots.map((s, i) => (
                <div
                  key={i}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => drop(i)}
                  onClick={() => {
                    if (drag !== null) drop(i);
                    else if (slots[i] !== null) { const next = [...slots]; next[i] = null; setSlots(next); }
                  }}
                  className={`rounded-xl border-2 p-3 text-center min-h-[64px] flex flex-col items-center justify-center cursor-pointer ${s !== null && s === i ? 'bg-emerald-500/30 border-emerald-400' : 'bg-white/5 border-white/20'}`}
                >
                  <div className="text-xs text-stone-300">{ru.slotNames[i]}</div>
                  <div className="font-bold text-sm">{s !== null ? ru.pageNames[s] : '—'}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="flex gap-2 mt-4">
          <button onClick={onClose} className="flex-1 bg-white/10 py-3 rounded-xl">Закрыть</button>
          <button disabled={!correct} onClick={onComplete} className={`flex-1 py-3 rounded-xl font-bold ${correct ? 'bg-amber-500 text-black' : 'bg-white/10 text-white/40'}`}>
            {filled && !correct ? 'Порядок неверный' : 'Собрать книгу'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function EndingUI({ ending, onChoose, onAgain }: { ending: 'home' | 'stay' | null; onChoose: (e: 'home' | 'stay') => void; onAgain: () => void }) {
  if (!ending) {
    return (
      <div className="absolute inset-0 z-30 bg-black/85 backdrop-blur flex items-center justify-center p-4">
        <div className="bg-stone-900 border border-amber-500/40 rounded-2xl p-6 w-full max-w-md text-white text-center">
          <div className="font-display text-2xl font-bold">{ru.victory}</div>
          <div className="text-stone-300 mt-2">Книга собрана. Портал открыт. Выбор за вами.</div>
          <div className="grid gap-2 mt-4">
            <button onClick={() => onChoose('home')} className="bg-amber-500 text-black font-bold py-3 rounded-xl">{ru.endingHome} — {ru.endingHomeText}</button>
            <button onClick={() => onChoose('stay')} className="bg-purple-500 text-white font-bold py-3 rounded-xl">{ru.endingStay} — {ru.endingStayText}</button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="absolute inset-0 z-30 bg-black/90 backdrop-blur flex items-center justify-center p-4">
      <div className="text-center text-white max-w-md">
        <div className="font-display text-3xl font-bold">{ru.victory}</div>
        <div className="text-stone-300 mt-3">{ending === 'home' ? ru.endingHomeText : ru.endingStayText}</div>
        <button onClick={onAgain} className="mt-6 bg-amber-500 text-black font-bold px-8 py-3 rounded-xl">{ru.playAgain}</button>
      </div>
    </div>
  );
}

export function DeathUI({ onRespawn }: { onRespawn: () => void }) {
  return (
    <div className="absolute inset-0 z-20 bg-red-950/80 backdrop-blur flex items-center justify-center p-4">
      <div className="text-center text-white">
        <div className="font-display text-4xl font-bold">{ru.gameOver}</div>
        <button onClick={onRespawn} className="mt-6 bg-amber-500 text-black font-bold px-8 py-3 rounded-xl">{ru.respawn} (Enter)</button>
      </div>
    </div>
  );
}
