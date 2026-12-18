// Headless-прогон настоящего Game: сцена, движение, загрузка всех уровней, правило портала.
// Проверяет то, что не видно в обычных unit-тестах: камера не уходит в NaN, мир существует.
import { JSDOM } from 'jsdom';

let fails = 0;
const ok = (m: string) => console.log('  ✓ ' + m);
const bad = (m: string) => { console.log('  ✗ ' + m); fails++; };
const assert = (cond: boolean, m: string) => (cond ? ok(m) : bad(m));

async function setupDom() {
  const dom = new JSDOM('<!doctype html><html><body><div id="mount"></div></body></html>', {
    url: 'http://localhost/', pretendToBeVisual: true,
  });
  const w: any = dom.window;
  const g: any = globalThis;
  const setG = (k: string, v: any) => { try { Object.defineProperty(g, k, { value: v, configurable: true, writable: true }); } catch { /* ignore */ } };
  g.window = w;
  setG('document', w.document);
  setG('navigator', w.navigator);
  setG('location', w.location);
  setG('HTMLElement', w.HTMLElement);
  setG('Node', w.Node);
  setG('Event', w.Event);
  setG('MouseEvent', w.MouseEvent);
  setG('KeyboardEvent', w.KeyboardEvent);
  setG('getComputedStyle', w.getComputedStyle);
  g.requestAnimationFrame = (cb: any) => setTimeout(() => cb(Date.now()), 16);
  g.cancelAnimationFrame = (id: any) => clearTimeout(id);
  w.requestAnimationFrame = g.requestAnimationFrame;
  w.cancelAnimationFrame = g.cancelAnimationFrame;
  w.AudioContext = class {
    createGain() { return { gain: { value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
    createOscillator() { return { type: '', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }; }
    createBuffer() { return { getChannelData: () => new Float32Array(1) }; }
    createBufferSource() { return { buffer: null, connect() {}, start() {} }; }
    createBiquadFilter() { return { type: '', frequency: { value: 0 }, connect() {} }; }
    get destination() { return {}; }
    get currentTime() { return 0; }
    get sampleRate() { return 44100; }
    close() {}
  };
  const mount = w.document.getElementById('mount');
  Object.defineProperty(mount, 'clientWidth', { value: 1280 });
  Object.defineProperty(mount, 'clientHeight', { value: 720 });
  return { w, mount };
}

(async () => {
  const { mount } = await setupDom();
  const THREE = await import('../node_modules/three/build/three.module.js');
  const { Game } = await import('../src/game/Game');
  const { defaultStats } = await import('../src/game/types');

  const game: any = new Game(mount, defaultStats(), () => {});
  await game.init();
  await new Promise((r) => setTimeout(r, 200));

  const finite = (v: any) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
  const countMeshes = () => { let n = 0; game.scene.traverse((o: any) => { if (o.isMesh) n++; }); return n; };

  // 1. мир построен, камера стоит там, где надо
  assert(countMeshes() > 50, `уровень 1: мешей ${countMeshes()}`);
  assert(finite(game.camera.position), `камера конечна: ${game.camera.position.toArray().map((n: number) => +n.toFixed(2))}`);
  assert(finite(game.pos), 'позиция игрока конечна');
  assert(game.renderer.calls > 0, `рендер вызывался (${game.renderer.calls} кадров)`);

  // 2. движение вперёд и «плохие» кадры с dt = 0
  const start = game.pos.clone();
  game.input.keys.add('KeyW');
  for (let i = 0; i < 120; i++) game.updatePlayer(i % 3 === 0 ? 0 : 0.016);
  game.input.keys.delete('KeyW');
  assert(finite(game.pos), 'после движения с dt=0 позиция конечна');
  assert(game.pos.distanceTo(start) > 1, `игрок сдвинулся на ${game.pos.distanceTo(start).toFixed(2)} м`);

  // 3. все 8 уровней загружаются без исключений
  for (let id = 1; id <= 8; id++) {
    try {
      game.loadLevel(id);
      const meshes = countMeshes();
      const okLevel = meshes > 30 && finite(game.camera.position) && finite(game.pos);
      assert(okLevel, `уровень ${id} (${game.levelDef.name}): мешей ${meshes}, камера ${okLevel ? 'ок' : 'битая'}`);
    } catch (e: any) {
      bad(`уровень ${id}: исключение — ${e?.message || e}`);
    }
  }

  // 4. правило портала: рычаги без страницы → выброс на старт; со страницей → следующий уровень
  game.loadLevel(1);
  for (const l of game.levers) l.activated = true;
  game.pos.set(...(game.levelDef.portalPos as [number, number, number]));
  game.tryPortal();
  const spawn = game.levelDef.spawn;
  const thrownBack = Math.abs(game.pos.x - spawn[0]) < 0.01 && Math.abs(game.pos.z - spawn[2]) < 0.01;
  assert(thrownBack && game.stats.level === 1, 'портал без страницы выбрасывает на старт');

  game.stats.pages[0] = true;
  game.pos.set(...(game.levelDef.portalPos as [number, number, number]));
  game.tryPortal();
  assert(game.stats.level === 2 && game.levelDef.id === 2, 'портал со страницей ведёт на уровень 2');

  // 5. в кадре действительно есть геометрия (а не только фон)
  game.loadLevel(1);
  for (let i = 0; i < 5; i++) game.updatePlayer(0.016);
  game.camera.updateMatrixWorld();
  const frustum = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(game.camera.projectionMatrix, game.camera.matrixWorldInverse)
  );
  let visible = 0;
  game.scene.traverse((o: any) => {
    if (!o.isMesh) return;
    const b = new THREE.Box3().setFromObject(o);
    if (Number.isFinite(b.min.x) && frustum.intersectsBox(b)) visible++;
  });
  assert(visible > 20, `мешей в поле зрения: ${visible}`);

  game.destroy();
  console.log(fails === 0 ? '\nOK: игровой прогон пройден' : `\nОШИБОК: ${fails}`);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
