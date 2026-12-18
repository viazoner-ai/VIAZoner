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
    // «в стене» = бокс перекрывает тело игрока, а не просто крыша над головой
    const inWall = game.levelDef.boxes.some((b: any) => {
      const top = b.pos[1] + b.size[1] / 2;
      const bottom = b.pos[1] - b.size[1] / 2;
      if (bottom > pos.y + 1.8) return false;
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
    const rig = victim.mesh.userData.rig;
    const tilt = rig ? Math.abs(rig.body.rotation.x) : Math.abs(victim.mesh.rotation.z);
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

  // 7h. модели монстров артикулированные: есть ноги/руки/голова, шаг и поворот по движению
  {
    const { buildEnemyMesh } = await import('../src/assets/procedural/models');
    for (const id of ['Stalker', 'Ettin', 'Ophidon' as any, 'Golem', 'Revenant']) {
      if (id === 'Ophidon') continue;
      const mesh = buildEnemyMesh(id, 0x556644, 1);
      const rig = mesh.userData.rig;
      assert(!!rig && !!rig.hipL && !!rig.hipR && !!rig.armL && !!rig.armR && !!rig.head,
        `${id}: есть суставы (ноги/руки/голова)`);
    }

    game.loadLevel(1);
    game.graceT = 0;
    const walker: any = game.enemies.find((e: any) => !e.isBoss && !e.def.flying);
    if (walker && walker.mesh.userData.rig) {
      // ставим героя рядом, чтобы монстр пошёл (chase)
      game.pos.set(walker.pos.x, 1.85, walker.pos.z + 6);
      const legBefore = walker.mesh.userData.rig.hipL.rotation.x;
      let maxLeg = 0;
      for (let i = 0; i < 40; i++) {
        game.updateEnemies(0.016);
        maxLeg = Math.max(maxLeg, Math.abs(walker.mesh.userData.rig.hipL.rotation.x - legBefore));
      }
      assert(maxLeg > 0.2, `шаг ногами: амплитуда бедра ${maxLeg.toFixed(2)} рад`);
      // смотрит в сторону движения
      const dir = new THREE.Vector3(game.pos.x - walker.pos.x, 0, game.pos.z - walker.pos.z).normalize();
      const want = Math.atan2(dir.x, dir.z);
      const diff = Math.abs(((walker.mesh.rotation.y - want + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      assert(diff < 0.35, `смотрит по движению (расхождение ${diff.toFixed(2)} рад), а не боком`);

      // от монстра реально можно убежать: вне «поводка» он теряет цель
      game.pos.set(walker.pos.x + 90, 1.85, walker.pos.z);
      for (let i = 0; i < 12; i++) game.updateEnemies(0.016);
      assert(walker.state === 'idle' && !walker.alerted,
        `убежали: монстр потерял цель (state ${walker.state})`);
      const { BESTIARY } = await import('../src/game/types');
      const fastest = Math.max(...Object.values(BESTIARY as any).map((d: any) => d.speed as number));
      assert(fastest < 7.5, `монстры медленнее бега героя (макс ${fastest})`);
      // и не преследует героя, а возвращается к своему месту обитания
      const toPlayer0 = walker.pos.distanceTo(game.pos);
      for (let i = 0; i < 90; i++) game.updateEnemies(0.016);
      assert(walker.pos.distanceTo(game.pos) > toPlayer0 * 0.98,
        'без цели монстр не бежит за героем');
      // вернулся в свой район: ставим его в 12 м от дома и отпускаем
      walker.alerted = false;
      walker.state = 'idle';
      walker.pos.set(walker.home.x + 12, walker.pos.y, walker.home.z);
      game.pos.set(walker.home.x + 90, 1.85, walker.home.z);
      const homeBefore = walker.pos.distanceTo(walker.home);
      for (let i = 0; i < 160; i++) { walker.alerted = false; game.updateEnemies(0.016); }
      assert(walker.pos.distanceTo(walker.home) < homeBefore - 1,
        `без цели монстр идёт домой (${homeBefore.toFixed(1)} → ${walker.pos.distanceTo(walker.home).toFixed(1)} м)`);
    }

    // габариты моделей: никакая деталь не «улетает» вперёд/в стороны и не уходит под пол
    {
      const { buildBossMesh } = await import('../src/assets/procedural/models');
      for (const id of ['Stalker', 'Ettin', 'Golem', 'Revenant', 'Ophidian', 'Korax']) {
        const mesh = id === 'Korax' ? buildBossMesh(id) : buildEnemyMesh(id, 0x556644, 1);
        mesh.updateMatrixWorld(true);
        const bb = new THREE.Box3().setFromObject(mesh);
        const size = bb.getSize(new THREE.Vector3());
        assert(size.z < size.y * 0.8, `${id}: корпус не растянут вперёд (z ${size.z.toFixed(2)} при высоте ${size.y.toFixed(2)})`);
        assert(size.x < size.y * 1.0, `${id}: не шире, чем высок (x ${size.x.toFixed(2)})`);
        assert(bb.min.y > -0.45 * (size.y / 2), `${id}: не проваливается под пол (min.y ${bb.min.y.toFixed(2)})`);
        let stray = 0;
        mesh.traverse((o: any) => {
          if (!o.isMesh) return;
          const p = new THREE.Vector3();
          o.getWorldPosition(p);
          if (Math.abs(p.z) > 0.55 * size.y || Math.abs(p.x) > 0.55 * size.y) stray++;
        });
        assert(stray === 0, `${id}: деталей, торчащих вперёд/в стороны — ${stray}`);
      }
    }
  }

  // 7i. анимации атаки: замах рукой, прыжок-укус, колдовство, удар всем телом
  {
    const { spawnEnemy, animateEnemy, rigOf } = await import('../src/entities/Enemy');
    const probe = (enemyId: string, kind?: string) => {
      const e: any = spawnEnemy(game.scene, enemyId, new THREE.Vector3(0, 0, 0));
      if (kind) e.def = { ...e.def, attack: kind };
      e.state = 'attack';
      e.attackDur = 0.6;
      e.attackT = 0.6;
      const rig = rigOf(e)!;
      const armBefore = rig.armR ? rig.armR.rotation.x : 0;
      let maxArm = 0, maxLift = 0, maxLean = 0, maxArmL = 0;
      for (let i = 0; i < 30; i++) {
        animateEnemy(e, 0.016);
        if (rig.armR) maxArm = Math.max(maxArm, Math.abs(rig.armR.rotation.x));
        if (rig.armL) maxArmL = Math.max(maxArmL, Math.abs(rig.armL.rotation.x));
        maxLift = Math.max(maxLift, rig.body.position.y);
        maxLean = Math.max(maxLean, Math.abs(rig.body.rotation.x));
      }
      return { e, rig, armBefore, maxArm, maxArmL, maxLift, maxLean };
    };
    const swing = probe('Ettin', 'swing');
    assert(swing.maxArm > 1.2, `замах рукой: амплитуда ${swing.maxArm.toFixed(2)} рад`);
    const bite = probe('Stalker', 'bite');
    assert(bite.maxLift > 0.2, `прыжок-укус: отрыв от земли ${bite.maxLift.toFixed(2)} м`);
    const cast = probe('Banshee', 'cast');
    assert(cast.maxArmL > 1.0 && cast.maxArm > 1.0, `колдовство: обе руки вверх (${cast.maxArm.toFixed(2)}/${cast.maxArmL.toFixed(2)} рад)`);
    const slam = probe('Golem', 'slam');
    assert(slam.maxArm > 1.0 && slam.maxLean > 0.1, `удар всем телом: замах ${slam.maxArm.toFixed(2)}, наклон ${slam.maxLean.toFixed(2)}`);
    // всадник-кентавр и боссы тоже умеют замахиваться
    const bossId = 'Maulotaur';
    const { spawnBoss } = await import('../src/entities/bosses');
    const boss: any = spawnBoss(game.scene, bossId, new THREE.Vector3(4, 0, 4));
    boss.attackDur = 0.6; boss.attackT = 0.6;
    const brig = rigOf(boss)!;
    let bossArm = 0;
    for (let i = 0; i < 30; i++) { animateEnemy(boss, 0.016); if (brig.armR) bossArm = Math.max(bossArm, Math.abs(brig.armR.rotation.x)); }
    assert(bossArm > 1.0, `босс тоже замахивается (${bossArm.toFixed(2)} рад)`);
  }

  // 7j. с монстров выпадают аптечки/мана/зелья, а рычаг будит стражу у портала
  {
    game.loadLevel(1);
    game.graceT = 0;
    const before = game.pickups.length;
    const foes = [...game.enemies];
    for (const e of foes) { e.hp = 0; (game as any).onEnemyKilled(e, 'staff'); }
    const dropped = game.pickups.length - before;
    assert(dropped >= 2, `с врагов выпадает добыча (${dropped} предметов с ${foes.length} врагов)`);
    const kinds = new Set(game.pickups.slice(before).map((p: any) => p.kind));
    assert(kinds.has('health') || kinds.has('mana'), `дроп — аптечки/мана (${[...kinds].join(', ')})`);

    // рычаг → стража у портала
    const wasCount = game.enemies.length;
    const spawned = game.spawnAmbush(2);
    assert(spawned === 2, `рычаг вызывает стражу (${spawned} врага)`);
    const ambush = game.enemies.slice(wasCount);
    const portal = new THREE.Vector3(game.levelDef.portalPos[0], 0, game.levelDef.portalPos[2]);
    for (const a of ambush) {
      const d = Math.hypot(a.pos.x - portal.x, a.pos.z - portal.z);
      assert(d < 9, `стража появляется у портала (${d.toFixed(1)} м)`);
      assert(!game.enemyBlocked(a.pos), 'стража не появляется внутри стены');
    }
  }

  // 7k. уровни — настоящие постройки: у зданий есть крыша, а не отдельные стены
  {
    const { LEVELS } = await import('../src/levels/levels');
    for (const def of LEVELS) {
      // крыша = горизонтальная плита над стенами (скат или плоская) либо пещерный свод
      const roofs = def.boxes.filter((b: any) =>
        b.size[1] <= 0.7 && Math.min(b.size[0], b.size[2]) >= 4 && b.pos[1] >= 3);
      assert(roofs.length >= 2, `уровень ${def.id}: у построек есть крыши (${roofs.length})`);
      const walls = def.boxes.filter((b: any) => b.size[1] >= 2.5 && b.size[0] * b.size[2] <= 2);
      assert(walls.length >= 4, `уровень ${def.id}: есть опоры/колонны (${walls.length})`);
    }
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
