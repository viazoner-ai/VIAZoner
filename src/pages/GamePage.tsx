import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Game, type HUDState } from '../game/Game';
import { defaultStats, type PlayerStats } from '../game/types';
import { loadGame, saveGame, hasSave, clearSave } from '../game/Save';
import { HUD, MainMenu, PauseMenu, BookUI, AltarUI, EndingUI, DeathUI } from '../ui/GameUI';
import { usePageTitle } from '../lib/router';

export default function GamePage() {
  usePageTitle('Тест игры');
  const mountRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<Game | null>(null);
  const [stats, setStats] = useState<PlayerStats>(() => loadGame() || defaultStats());
  const [hud, setHud] = useState<HUDState | null>(null);
  const [screen, setScreen] = useState<'menu' | 'game'>('menu');
  const [paused, setPaused] = useState(false);
  const [bookOpen, setBookOpen] = useState(false);
  const [altarOpen, setAltarOpen] = useState(false);
  const [showEnding, setShowEnding] = useState(false);
  const [ending, setEnding] = useState<'home' | 'stay' | null>(null);
  const [loading, setLoading] = useState(false);
  const [fatal, setFatal] = useState<string | null>(null);

  const startGame = useCallback(async (s: PlayerStats) => {
    setLoading(true);
    setStats(s);
    saveGame(s);
    setScreen('game');
    setPaused(false);
    setBookOpen(false);
    setAltarOpen(false);
    setShowEnding(false);
    setEnding(null);
    setTimeout(async () => {
      if (!mountRef.current) { setLoading(false); return; }
      if (gameRef.current) { gameRef.current.destroy(); gameRef.current = null; }
      try {
        const g = new Game(mountRef.current, s, (h) => setHud({ ...h }));
        g.onAltar = () => { setAltarOpen(true); document.exitPointerLock?.(); };
        g.onLevelComplete = () => {};
        gameRef.current = g;
        await g.init();
        setLoading(false);
        g.input.requestLock();
      } catch (err: any) {
        // чаще всего это отсутствующий WebGL2 или заблокированный WASM
        console.error('[VIAZoner] не удалось запустить игру', err);
        setLoading(false);
        setFatal(err?.message ? `Не удалось запустить игру: ${err.message}` : 'Не удалось запустить игру.');
      }
    }, 50);
  }, []);

  const onResume = useCallback(() => {
    setPaused(false);
    gameRef.current?.setPaused(false);
    gameRef.current?.input.requestLock();
  }, []);

  const onContinue = useCallback(() => {
    const s = loadGame() || defaultStats();
    startGame(s);
  }, [startGame]);

  const onNew = useCallback(() => {
    clearSave();
    startGame(defaultStats());
  }, [startGame]);

  const onRestart = useCallback(() => {
    gameRef.current?.respawn();
    setPaused(false);
    gameRef.current?.setPaused(false);
  }, []);

  const onMenu = useCallback(() => {
    gameRef.current?.destroy();
    gameRef.current = null;
    setScreen('menu');
    setPaused(false);
    setBookOpen(false);
    setAltarOpen(false);
    setShowEnding(false);
    document.exitPointerLock?.();
  }, []);

  const onRespawn = useCallback(() => {
    gameRef.current?.respawn();
  }, []);

  const onAltarComplete = useCallback(() => {
    setAltarOpen(false);
    setShowEnding(true);
    setEnding(null);
    document.exitPointerLock?.();
  }, []);

  const onChooseEnding = useCallback((e: 'home' | 'stay') => {
    setEnding(e);
    setStats((s) => {
      const ns = { ...s, ending: e };
      saveGame(ns);
      return ns;
    });
    if (gameRef.current) gameRef.current.setStats({ ...gameRef.current.stats, ending: e });
  }, []);

  const onAgain = useCallback(() => {
    clearSave();
    onMenu();
  }, [onMenu]);

  // при уходе со страницы (переход на сайт) освобождаем ресурсы
  useEffect(() => () => {
    gameRef.current?.destroy();
    gameRef.current = null;
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (screen !== 'game') return;
      if (e.code === 'KeyB' && !altarOpen && !showEnding) {
        setBookOpen((open) => {
          const next = !open;
          // книга открывается на паузе, чтобы игрока не били во время чтения
          gameRef.current?.setPaused(next);
          setPaused(next);
          if (next) document.exitPointerLock?.();
          else gameRef.current?.input.requestLock();
          return next;
        });
      }
      if (e.code === 'Enter' && hud?.dead) onRespawn();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [screen, hud?.dead, altarOpen, showEnding, onRespawn]);

  const wasLocked = useRef(false);

  useEffect(() => {
    const onLock = () => {
      const locked = document.pointerLockElement !== null;
      if (locked) wasLocked.current = true;
      // пауза только если мышь была захвачена раньше: иначе игра «замирает» с первого кадра
      if (!locked && wasLocked.current && screen === 'game' && !altarOpen && !showEnding && !bookOpen) {
        if (gameRef.current) {
          setPaused(true);
          gameRef.current.setPaused(true);
        }
      }
    };
    document.addEventListener('pointerlockchange', onLock);
    return () => document.removeEventListener('pointerlockchange', onLock);
  }, [screen, altarOpen, showEnding, bookOpen]);

  const onCanvasClick = useCallback(() => {
    if (screen !== 'game' || bookOpen || altarOpen || showEnding) return;
    // клик по экрану всегда возвращает в игру: так нельзя «застрять» в паузе
    if (paused) { onResume(); return; }
    gameRef.current?.input.requestLock();
  }, [screen, paused, bookOpen, altarOpen, showEnding, onResume]);

  const inGame = screen === 'game';
  // страницы берём из актуального HUD: игровой цикл не обновляет React-состояние stats
  const pages = hud?.pages ?? stats.pages;
  const showHUD = inGame && hud && !paused && !bookOpen && !altarOpen && !showEnding && !hud.dead;

  return (
    <div className="fixed inset-0 bg-black overflow-hidden" onClick={onCanvasClick}>
      <div ref={mountRef} className="absolute inset-0" />
      {loading && <div className="absolute inset-0 z-40 bg-black flex items-center justify-center text-white">Загрузка…</div>}
      {fatal && (
        <div className="absolute inset-0 z-50 bg-black flex flex-col gap-4 items-center justify-center p-6 text-center text-white">
          <div className="font-display text-2xl font-bold text-amber-400">VIAZoner</div>
          <div className="max-w-md text-sm text-stone-300">{fatal}</div>
          <div className="max-w-md text-xs text-stone-500">Нужен браузер с WebGL2 и включённым JavaScript. Попробуйте обновить страницу или открыть игру в Chrome/Firefox.</div>
          <div className="flex gap-2">
            <button onClick={() => { setFatal(null); onContinue(); }} className="bg-amber-500 text-black font-bold px-5 py-2.5 rounded-xl">Повторить</button>
            <a href="./" className="bg-white/10 px-5 py-2.5 rounded-xl">На volonter.by</a>
          </div>
        </div>
      )}
      {showHUD && <HUD h={hud!} />}
      {inGame && hud?.dead && <DeathUI onRespawn={onRespawn} />}
      {screen === 'menu' && <MainMenu hasSave={hasSave()} onStart={onContinue} onContinue={onContinue} onNew={onNew} />}
      {inGame && paused && !bookOpen && !altarOpen && !showEnding && <PauseMenu onResume={onResume} onRestart={onRestart} onMenu={onMenu} />}
      {inGame && bookOpen && <BookUI pages={pages} onClose={() => {
        setBookOpen(false);
        setPaused(false);
        gameRef.current?.setPaused(false);
        gameRef.current?.input.requestLock();
      }} />}
      {inGame && altarOpen && <AltarUI pages={pages} onClose={() => setAltarOpen(false)} onComplete={onAltarComplete} />}
      {inGame && showEnding && <EndingUI ending={ending} onChoose={onChooseEnding} onAgain={onAgain} />}
    </div>
  );
}
