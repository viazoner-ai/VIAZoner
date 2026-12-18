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

const isDeadEnemy = (e: any) => e.state === 'dead';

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

  // 6. страницы и пикапы подбираются (раньше лежали ниже досягаемости камеры)
  game.loadLevel(1);
  const pickPage = game.pickups.find((p: any) => p.kind === 'page');
  assert(!!pickPage, 'страница уровня 1 создана');
  if (pickPage) {
    const pp = pickPage.mesh.position.clone();
    game.pos.set(pp.x, 1.85, pp.z + 0.9);
    game.updatePickups();
    assert(game.stats.pages[0] === true, 'страница подбирается, когда игрок подошёл');
  }
  // дропы с боссов (y = 0.5) тоже должны браться
  game.loadLevel(2);
  game.pickups.push(game.pickups.length ? game.pickups[0] : null);
  game.pickups.pop();
  const drop = { mesh: new THREE.Group(), kind: 'health', data: {}, taken: false } as any;
  drop.mesh.position.set(0, 0.5, 0);
  game.scene.add(drop.mesh);
  game.pickups.push(drop);
  game.hp = 10;
  game.pos.set(0, 1.85, 0.4);
  game.updatePickups();
  assert(game.hp > 10, 'аптечка с высоты 0.5 м подбирается');

  // 7. враги не застревают в стенах и обходят препятствия
  for (const lvl of [1, 5, 8]) {
    game.loadLevel(lvl);
    game.pos.set(0, 1.85, 8);
    const groundEnemies = game.enemies.filter((e: any) => !e.def.flying);
    const blockedBefore = groundEnemies.filter((e: any) => game.enemyBlocked(e.pos)).length;
    const probe: any = game.enemies.find((e: any) => !e.isBoss && e.state !== 'dead');
    const startPos = probe ? probe.pos.clone() : null;
    for (let i = 0; i < 400; i++) {
      game.updatePlayer(0.016);
      game.updateEnemies(0.016);
    }
    const blockedAfter = groundEnemies.filter((e: any) => game.enemyBlocked(e.pos)).length;
    const moved = probe && startPos ? probe.pos.distanceTo(startPos) : 0;
    assert(blockedAfter === 0, `уровень ${lvl}: врагов в стенах ${blockedBefore} → ${blockedAfter}`);
    assert(!probe || moved > 0.5, `уровень ${lvl}: враг двигается (${moved.toFixed(2)} м за 6.4 с)`);
  }

  // 7b. страницы на уровнях не замурованы в стены
  for (let id = 1; id <= 8; id++) {
    game.loadLevel(id);
    const pages = game.pickups.filter((p: any) => p.kind === 'page');
    if (!pages.length) { ok(`уровень ${id}: страница выдаётся отдельно (алтарь/босс)`); continue; }
    const pos = pages[0].mesh.position;
    const inWall = game.levelDef.boxes.some((b: any) => {
      const top = b.pos[1] + b.size[1] / 2;
      return top > pos.y + 0.2 && Math.abs(pos.x - b.pos[0]) < b.size[0] / 2 && Math.abs(pos.z - b.pos[2]) < b.size[2] / 2;
    });
    assert(!inWall, `уровень ${id}: страница не в стене (${pos.x}, ${pos.z})`);
  }

  // 7c. после перехода на следующий уровень игрок может идти во все стороны
  for (let id = 1; id <= 7; id++) {
    game.loadLevel(id);
    for (const l of game.levers) l.activated = true;
    game.stats.pages[id - 1] = true;
    // на 7-м уровне третий «рычаг» — победа над триадой
    for (const b of game.triadBosses) b.state = 'dead';
    game.pos.set(game.levelDef.portalPos[0], 1.85, game.levelDef.portalPos[2]);
    game.tryPortal();
    const nextId = id + 1;
    let movedAllDirs = 0;
    for (const key of ['KeyW', 'KeyS', 'KeyA', 'KeyD']) {
      const start = game.pos.clone();
      game.input.keys.add(key);
      for (let i = 0; i < 45; i++) game.updatePlayer(0.016);
      game.input.keys.delete(key);
      if (game.pos.distanceTo(start) > 0.6) movedAllDirs++;
      game.pos.copy(start);
    }
    assert(movedAllDirs >= 3, `переход на уровень ${nextId}: движения ${movedAllDirs}/4`);
    assert(game.stats.level === nextId && game.levelDef.id === nextId, `переход на уровень ${nextId} состоялся`);
  }

  // 7d. подъём: лестница на площадку проходится пешком (авто-шаг)
  game.loadLevel(3);
  const rise = game.levelDef.boxes
    .filter((b: any) => b.size[1] > 2.5 && b.size[0] > 6 && b.size[2] > 6)
    .sort((a: any, b: any) => b.size[1] - a.size[1])[0];
  if (rise) {
    const startY = game.pos.y;
    game.pos.set(rise.pos[0], 1.85, rise.pos[2] + rise.size[2] / 2 + 10);
    game.yaw = 0; // смотрим в -Z, то есть в сторону площадки
    game.input.keys.add('KeyW');
    for (let i = 0; i < 300; i++) game.updatePlayer(0.016);
    game.input.keys.delete('KeyW');
    assert(game.pos.y > startY + 1.5, `подъём на площадку: высота ${game.pos.y.toFixed(2)} (было ${startY.toFixed(2)})`);
  }

  // 7e. полоска здоровья над монстром
  game.loadLevel(1);
  game.graceT = 0;
  const victim: any = game.enemies.find((e: any) => !e.isBoss);
  if (victim) {
    game.pos.copy(victim.pos).add(new THREE.Vector3(0, 0, 5));
    victim.hp = victim.maxHp * 0.5;
    game.syncHealthBars();
    assert(!!victim.bar, 'полоска здоровья создана');
    const ratio = victim.bar ? victim.bar.fill.scale.x / (victim.bar.group.userData.width as number) : 0;
    assert(Math.abs(ratio - 0.5) < 0.02, `полоска показывает 50% (${(ratio * 100).toFixed(0)}%)`);
    victim.hp = victim.maxHp * 0.15;
    game.syncHealthBars();
    const low = victim.bar ? victim.bar.fill.scale.x / (victim.bar.group.userData.width as number) : 0;
    assert(low < 0.2, `при низком HP полоска короче (${(low * 100).toFixed(0)}%)`);

    // урон → смерть: тело падает на бок, а не проваливается сразу
    victim.hp = 0;
    victim.state = 'dead';
    const yBefore = victim.mesh.position.y;
    for (let i = 0; i < 25; i++) game.updateEnemies(0.016);
    const tilt = Math.abs(victim.mesh.rotation.z);
    assert(tilt > 1.2 && victim.mesh.position.y > yBefore - 0.15,
      `смерть: наклон ${tilt.toFixed(2)} рад, смещение по Y ${(victim.mesh.position.y - yBefore).toFixed(2)} м`);
    assert(!victim.bar || victim.bar.group.visible === false, 'полоска гаснет после смерти');
  }

  // 7f. камера всегда в текущей сцене → оружие в руках видно на всех уровнях
  for (let id = 1; id <= 8; id++) {
    game.loadLevel(id);
    assert(game.camera.parent === game.scene, `уровень ${id}: камера в сцене (оружие видно)`);
  }
  assert(!!game.viewModel && game.viewModel.parent === game.camera, 'модель оружия прикреплена к камере');

  // 7g. враги стоят на полу, а не утопают в нём
  for (const lvl of [1, 2, 5, 8]) {
    game.loadLevel(lvl);
    game.graceT = 0;
    for (let i = 0; i < 20; i++) game.updateEnemies(0.016);
    const buried = game.enemies.filter((e: any) => !e.def.flying && !isDeadEnemy(e) && e.pos.y < 0.2);
    assert(buried.length === 0, `уровень ${lvl}: врагов в полу ${buried.length}`);
  }

  // 8. процедурные текстуры действительно есть
  const { getSurface, surfaceForTheme } = await import('../src/assets/procedural/textures');
  const stone = getSurface('stone', 2);
  const img: any = stone.map.image;
  assert(!!img && img.width > 0 && img.data.length === img.width * img.height * 4, `текстура камня ${img?.width}×${img?.height}`);
  assert(!!stone.normalMap && !!stone.roughnessMap, 'у поверхности есть карты нормалей и шероховатости');
  const theme = surfaceForTheme('forest');
  assert(theme.floor === 'grass' && theme.wall === 'rock', 'тема уровня даёт свои поверхности');
  let textured = 0;
  let meshes = 0;
  game.scene.traverse((o: any) => {
    if (!o.isMesh) return;
    meshes++;
    const m = o.material as any;
    if (m && (m.map || (Array.isArray(m) && m.some((x: any) => x.map)))) textured++;
  });
  assert(textured / meshes > 0.6, `мешей с текстурами: ${textured}/${meshes}`);

  game.destroy();
  console.log(fails === 0 ? '\nOK: игровой прогон пройден' : `\nОШИБОК: ${fails}`);
  process.exit(fails === 0 ? 0 : 1);
})().catch((e) => { console.error('FAIL', e); process.exit(1); });
