// VIAZoner: ядро игры — Three.js + Rapier, FPS-контроллер, бой, головоломки, боссы
import * as THREE from 'three';
import { Physics } from './Physics';
import { Input } from './Input';
import { GameAudio } from './Audio';
import { saveGame } from './Save';
import { getLevel, type LevelDef } from '../levels/levels';
import { BESTIARY, WEAPONS, WEAPON_ORDER, type PlayerStats, type WeaponId, type MagicType, type PotionId } from './types';
import { spawnEnemy, updateEnemy, damageEnemy, animateDeath, type Enemy } from '../entities/Enemy';
import { spawnBoss, updateBoss, type BossAction } from '../entities/bosses';
import { spawnLever, spawnDoor, spawnPlate, spawnBreakWall, type LeverEntity, type DoorEntity, type PlateEntity, type BreakWall } from '../entities/Lever';
import { Portal } from '../entities/Portal';
import { spawnProjectile, type Projectile } from '../entities/Projectile';
import { spawnPickup, type Pickup } from '../entities/Pickup';
import { createHealthBar, setHealthBarRatio, disposeHealthBar, type HealthBar } from '../entities/HealthBar';
import { surfaceForTheme, surfaceMaterial, waterMaterial, getEdgeAlpha, type SurfaceKind } from '../assets/procedural/textures';
import { buildWeaponViewModel } from '../assets/procedural/models';
import { getStageDef, checkAchievements, applyFind } from '../weapons/Weapons';

export interface HUDState {
  hp: number; maxHp: number; mana: number; maxMana: number;
  level: number; levelName: string;
  leversDone: number; leversTotal: number;
  pages: boolean[];
  weapon: WeaponId; weaponStage: number; weaponName: string;
  potions: PotionId[]; potionCounts: Record<PotionId, number>;
  message: string; messageT: number;
  interact: string | null;
  boss: { name: string; hp: number; maxHp: number } | null;
  kills: number;
  paused: boolean; dead: boolean; altarOpen: boolean; ending: 'home' | 'stay' | null;
  pageCount: number;
  /** захвачена ли мышь (pointer lock) — иначе игрок не может целиться */
  locked: boolean;
}

export class Game {
  renderer!: THREE.WebGLRenderer;
  scene!: THREE.Scene;
  camera!: THREE.PerspectiveCamera;
  physics = new Physics();
  input!: Input;
  audio = new GameAudio();
  stats: PlayerStats;
  onHUD: (h: HUDState) => void;
  onLevelComplete?: () => void;
  onAltar?: () => void;
  onEnding?: (e: 'home' | 'stay') => void;

  // состояние уровня
  levelDef!: LevelDef;
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  levers: LeverEntity[] = [];
  doors: DoorEntity[] = [];
  plates: PlateEntity[] = [];
  breakWalls: BreakWall[] = [];
  portal!: Portal;
  viewModel: THREE.Group | null = null;
  /** остаток анимации удара (сек) и какая рука бьёт */
  swingT = 0;
  swingSide = 1;
  torches: THREE.PointLight[] = [];

  // игрок
  pos = new THREE.Vector3(0, 1.6, 18);
  vel = new THREE.Vector3();
  yaw = 0;
  pitch = 0;
  onGround = true;
  hp = 100; mana = 100;
  dot = 0; dotTime = 0; dotType: MagicType = 'physical';
  invisT = 0; speedT = 0;
  attackCd = 0;
  kills = 0;
  sequenceProgress = 0; // для B
  message = ''; messageT = 0;
  interact = '';
  bossRef: Enemy | null = null;
  triadBosses: Enemy[] = [];
  koraxDead = false;
  altarOpened = false;
  running = false;
  paused = false;
  dead = false;
  clock = new THREE.Clock();
  raf = 0;
  lastTime = 0;
  sandstormT = 0;
  fireTrail: { pos: THREE.Vector3; t: number }[] = [];
  acidPools: { pos: THREE.Vector3; t: number; dmg: number }[] = [];

  private container: HTMLElement;
  private onResize = () => this.resize();
  /** сколько секунд после появления враги не атакуют */
  graceT = 0;

  constructor(container: HTMLElement, stats: PlayerStats, onHUD: (h: HUDState) => void) {
    this.container = container;
    this.stats = stats;
    this.onHUD = onHUD;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    container.appendChild(this.renderer.domElement);
    this.input = new Input(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(75, (container.clientWidth || window.innerWidth) / (container.clientHeight || window.innerHeight), 0.1, 300);
    this.scene = new THREE.Scene();
    window.addEventListener('resize', this.onResize);
  }

  /** Подгоняем канвас и камеру под размер контейнера (иначе картинка растягивается). */
  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  async init() {
    await this.physics.init();
    this.audio.init();
    this.loadLevel(this.stats.level);
    this.running = true;
    this.loop();
  }

  loadLevel(id: number) {
    // очистка
    if (this.scene) {
      this.scene.traverse((o) => {
        if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as any)?.dispose?.(); }
      });
    }
    this.scene = new THREE.Scene();
    // камера была ребёнком ПРЕДЫДУЩЕЙ сцены: без этого её дети (оружие в руках)
    // не попадали в рендер нового уровня — «оружия не видно»
    this.scene.add(this.camera);
    for (const e of this.enemies) if (e.bar) { disposeHealthBar(e.bar); e.bar = undefined; }
    this.enemies = []; this.projectiles = []; this.pickups = [];
    this.levers = []; this.doors = []; this.plates = []; this.breakWalls = [];
    this.torches = []; this.fireTrail = []; this.acidPools = [];
    this.bossRef = null; this.triadBosses = [];
    this.koraxDead = false; this.altarOpened = false;
    this.sequenceProgress = 0;
    this.dead = false; this.paused = false;
    this.hp = this.stats.hp; this.mana = this.stats.mana;
    this.dot = 0; this.dotTime = 0; this.invisT = 0; this.speedT = 0;

    const def = getLevel(id);
    this.levelDef = def;
    // физика: пересоздаём мир, чтобы коллайдеры прошлых уровней не оставались
    this.physics.reset();
    this.scene.background = new THREE.Color(def.sky);
    this.scene.fog = new THREE.FogExp2(def.fog, def.fogDensity);

    // свет: меньше «плоской» заливки, больше направленного — фактура читается
    const hemi = new THREE.HemisphereLight(def.ambient, 0x333333, 0.5);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(20, 30, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -40; sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40; sun.shadow.camera.bottom = -40;
    this.scene.add(sun);
    // факелы для тёмных уровней
    if (def.theme === 'bones' || def.theme === 'dungeon' || def.theme === 'fortress' || def.theme === 'final') {
      for (let i = 0; i < 6; i++) {
        const t = new THREE.PointLight(0xff8c00, 1.5, 15);
        t.position.set((i % 3 - 1) * 12, 3, (Math.floor(i / 3) - 0.5) * 16);
        this.scene.add(t); this.torches.push(t);
      }
    }

    // земля (процедурная фактура под тему уровня)
    const surf = surfaceForTheme(def.theme);
    const groundSize = def.bounds * 2 + 20;
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(groundSize, groundSize),
      surfaceMaterial(surf.floor, def.groundColor, Math.max(6, Math.round(groundSize / 4)), { roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // боксы (стены/полы/лестницы)
    for (const b of def.boxes) {
      const geo = new THREE.BoxGeometry(b.size[0], b.size[1], b.size[2]);
      const flat = b.size[1] < 0.8; // пол/ступень, а не стена
      const kind: SurfaceKind = flat ? surf.floor : surf.wall;
      const rep = Math.max(1, Math.round(Math.max(b.size[0], b.size[2]) / 4));
      const mat = this.boxMaterial(kind, b.color, rep);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(b.pos[0], b.pos[1], b.pos[2]);
      if (b.rot) mesh.rotation.set(b.rot[0], b.rot[1], b.rot[2]);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.scene.add(mesh);
      this.physics.addStaticBox(
        new THREE.Vector3(b.pos[0], b.pos[1], b.pos[2]),
        new THREE.Vector3(b.size[0] / 2, b.size[1] / 2, b.size[2] / 2),
        b.rot ? new THREE.Euler(b.rot[0], b.rot[1], b.rot[2]) : undefined
      );
    }

    // покрытия земли: тропы, дороги, трава, вода, болото
    this.waterMats = [];
    (def.zones || []).forEach((z, i) => {
      const [zx, zz, zw, zd] = z.rect;
      const isWater = z.kind === 'water' || z.kind === 'swamp';
      const repeat = Math.max(1, Math.round(Math.max(zw, zd) / (isWater ? 6 : 5)));
      const mat = isWater
        ? waterMaterial(z.kind as SurfaceKind, repeat)
        : surfaceMaterial(z.kind as SurfaceKind, 0xffffff, repeat, { roughness: 1 });
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -2;
      mat.polygonOffsetUnits = -2;
      // мягкая кромка: покрытия не выглядят нарисованными прямоугольниками
      mat.alphaMap = getEdgeAlpha();
      mat.transparent = true;
      mat.depthWrite = false;
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(zw, zd), mat);
      mesh.rotation.x = -Math.PI / 2;
      // чуть выше пола уровня (его верх — 0.25), чтобы покрытие было видно
      mesh.position.set(zx, 0.27 + i * 0.0012, zz);
      mesh.receiveShadow = !isWater;
      this.scene.add(mesh);
      if (isWater) {
        // своя копия текстуры: смещение для «течения» не должно двигать другие поверхности
        const flow = mat.map ? mat.map.clone() : null;
        if (flow) {
          flow.needsUpdate = true;
          flow.wrapS = THREE.RepeatWrapping;
          flow.wrapT = THREE.RepeatWrapping;
          mat.map = flow;
        }
        this.waterMats.push(mat);
      }
    });

    // декорации по теме
    this.addDecor(def);

    // портал
    this.portal = new Portal(this.scene, new THREE.Vector3(def.portalPos[0], 0, def.portalPos[2]));

    // рычаги/головоломки
    for (const l of def.levers) {
      this.levers.push(spawnLever(this.scene, l.id, l.type, new THREE.Vector3(l.pos[0], l.pos[1], l.pos[2]), { order: l.order, magic: l.magic, doorId: l.doorId }));
    }
    for (const d of def.doors) {
      this.doors.push(spawnDoor(this.scene, d.id, new THREE.Vector3(d.pos[0], d.pos[1], d.pos[2]), new THREE.Vector3(d.size[0], d.size[1], d.size[2])));
    }
    for (const p of def.plates) {
      this.plates.push(spawnPlate(this.scene, p.id, new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]), p.doorId));
    }
    for (const w of def.breakWalls) {
      this.breakWalls.push(spawnBreakWall(this.scene, w.id, new THREE.Vector3(w.pos[0], w.pos[1], w.pos[2]), new THREE.Vector3(w.size[0], w.size[1], w.size[2])));
    }

    // враги
    for (const e of def.enemies) {
      if (!BESTIARY[e.id]) continue;
      this.enemies.push(spawnEnemy(this.scene, e.id, new THREE.Vector3(e.pos[0], e.pos[1], e.pos[2])));
    }

    // босс
    if (def.boss) {
      if (def.boss.id === 'TriadMage') {
        const roles = ['Traductus', 'Zedek', 'Menelkir'];
        const names = ['Традуктус', 'Зедек', 'Менелкир'];
        roles.forEach((r, i) => {
          const b = spawnBoss(this.scene, 'TriadMage', new THREE.Vector3(def.boss!.pos[0] + (i - 1) * 4, 0, def.boss!.pos[2]));
          b.triadRole = r;
          b.def = { ...b.def, name: names[i] };
          b.hp = 200; b.maxHp = 200;
          this.triadBosses.push(b);
          this.enemies.push(b);
        });
        this.bossRef = this.triadBosses[0];
      } else {
        const b = spawnBoss(this.scene, def.boss.id, new THREE.Vector3(def.boss.pos[0], def.boss.pos[1], def.boss.pos[2]));
        this.enemies.push(b);
        this.bossRef = b;
      }
    }

    // пикапы
    for (const p of def.pickups) {
      this.pickups.push(spawnPickup(this.scene, p.kind, new THREE.Vector3(p.pos[0], p.pos[1], p.pos[2]), p.data));
    }
    // страница
    if (def.pageFromBoss || def.id === 8) {
      // страница выпадет с босса (на уровне 8 её выдаёт алтарь) —
      // иначе она спавнилась внутри стены рядом с алтарём и была недосягаема
    } else {
      this.pickups.push(spawnPickup(this.scene, 'page', new THREE.Vector3(def.pagePos[0], Math.max(def.pagePos[1], 1), def.pagePos[2]), { pageIndex: def.id - 1 }));
    }

    // игрок
    this.pos.set(def.spawn[0], 1.6, def.spawn[2]);
    this.pos.y = this.getGroundHeight(this.pos.x, this.pos.z) + 1.6;
    this.unstick();
    this.vel.set(0, 0, 0);
    this.graceT = 3;
    this.physics.createPlayer(this.pos);
    this.yaw = 0; this.pitch = 0; // смотрим вглубь уровня, портал в центре
    this.updateViewModel();
    this.updatePortalState();
    this.showMessage(`Уровень ${def.id}: ${def.name}. ${def.notes[0] || ''} (3 с враги не атакуют)`);
    this.pushHUD();
  }

  addDecor(def: LevelDef) {
    const rand = (a: number, b: number) => a + Math.random() * (b - a);
    const n = def.theme === 'forest' || def.theme === 'bones' ? 30 : def.theme === 'desert' ? 12 : 16;
    for (let i = 0; i < n; i++) {
      const x = rand(-def.bounds + 4, def.bounds - 4);
      const z = rand(-def.bounds + 4, def.bounds - 4);
      if (Math.abs(x) < 5 && Math.abs(z) < 5) continue; // не на портале
      if (Math.abs(x - def.spawn[0]) < 3 && Math.abs(z - def.spawn[2]) < 3) continue;
      let mesh: THREE.Object3D;
      if (def.theme === 'forest') {
        mesh = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.35, 3, 7), this.boxMaterial('wood', 0x5c4033, 2));
        trunk.position.y = 1.5; trunk.castShadow = true;
        const top = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.5, 8), this.boxMaterial('grass', 0x2d4a22, 2));
        top.position.y = 4; top.castShadow = true;
        mesh.add(trunk, top);
      } else if (def.theme === 'bones') {
        mesh = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 4, 6), this.boxMaterial('bone', 0x2a2a2a, 2));
        trunk.position.y = 2; trunk.castShadow = true;
        mesh.add(trunk);
      } else if (def.theme === 'desert') {
        mesh = new THREE.Group();
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 3, 6), this.boxMaterial('wood', 0x5c4033, 2));
        trunk.position.y = 1.5;
        const top = new THREE.Mesh(new THREE.SphereGeometry(1.2, 8, 6), this.boxMaterial('moss', 0x2e8b57, 2));
        top.position.y = 3.2; top.scale.y = 0.6;
        mesh.add(trunk, top);
      } else if (def.theme === 'ice') {
        mesh = new THREE.Mesh(new THREE.ConeGeometry(0.8, 2.5, 6), this.boxMaterial('ice', 0xa0d8ef, 1));
        mesh.position.y = 1.2;
      } else {
        mesh = new THREE.Mesh(new THREE.BoxGeometry(0.8, 2.5, 0.8), this.boxMaterial('stone', 0x555555, 1));
        mesh.position.y = 1.2;
      }
      mesh.position.x = x; mesh.position.z = z;
      this.scene.add(mesh);
    }
    // руны-подсказки на полу (для B)
    for (const l of this.levelDef?.levers || []) {
      if (l.type === 'B') {
        const rune = new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), new THREE.MeshBasicMaterial({ color: l.magic === 'fire' ? 0xff4500 : l.magic === 'ice' ? 0x00bfff : 0xffe600 }));
        rune.rotation.x = -Math.PI / 2;
        rune.position.set(l.pos[0], 0.06, l.pos[2] + 1);
        this.scene.add(rune);
      }
    }
  }

  /** Покачивание оружия при ходьбе и анимация удара (кулаки/посох/арбалет). */
  updateViewModelAnim(dt: number, moving: number) {
    const vm = this.viewModel;
    if (!vm) return;
    const t = performance.now() * 0.01;
    const id = this.stats.currentWeapon;
    this.swingT = Math.max(0, this.swingT - dt);
    // 0..1 с пиком в середине удара
    const p = this.swingT > 0 ? Math.sin((1 - this.swingT / (id === 'fists' ? 0.3 : 0.38)) * Math.PI) : 0;

    // базовое положение + покачивание при ходьбе
    let x = 0.42 + Math.cos(t * 0.5) * 0.005;
    let y = -0.34 + Math.sin(t) * 0.01 - moving * 0.012 * Math.abs(Math.sin(t * 2.2));
    let z = -0.62;
    let rx = 0;
    let ry = 0;
    let rz = 0;

    if (id === 'fists') {
      // кулаки не рисуем: удар читается по «толчку» камеры и врагу
      rz = this.swingSide * 0.25 * p;
    } else if (id === 'staff' || id === 'acidwand') {
      // посох: замах сверху-справа вниз-влево
      rz = -1.1 * p;
      rx = -0.5 * p;
      x -= 0.12 * p;
      y += 0.1 * p;
    } else if (id === 'crossbow') {
      // отдача
      z += 0.12 * p;
      rx = 0.22 * p;
      y -= 0.03 * p;
    } else if (id === 'firebook') {
      rx = -0.7 * p;
      y += 0.1 * p;
      rz = 0.2 * p;
    } else {
      z += 0.18 * p;
      rx = -0.35 * p;
    }

    vm.position.set(x, y, z);
    vm.rotation.set(rx, ry, rz);
  }

  updateViewModel() {
    if (this.viewModel) {
      this.camera.remove(this.viewModel);
      this.viewModel.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
    }
    const stage = this.stats.weapons[this.stats.currentWeapon] || 1;
    this.viewModel = buildWeaponViewModel(this.stats.currentWeapon, stage);
    this.camera.add(this.viewModel);
    // камера должна быть в текущей сцене, иначе оружие не отрисуется
    if (this.camera.parent !== this.scene) this.scene.add(this.camera);
  }

  showMessage(m: string) { this.message = m; this.messageT = 4; }

  getGroundHeight(x: number, z: number): number {
    let g = 0;
    for (const b of this.levelDef.boxes) {
      const top = b.pos[1] + b.size[1] / 2;
      if (Math.abs(x - b.pos[0]) < b.size[0] / 2 + 0.3 && Math.abs(z - b.pos[2]) < b.size[2] / 2 + 0.3) {
        if (top <= this.pos.y + 0.55) g = Math.max(g, top);
      }
    }
    // двери/стены не дают стоять (кроме открытых)
    return g;
  }

  private boxMats = new Map<string, THREE.MeshStandardMaterial>();

  /** Одинаковые стены переиспользуют один материал — меньше шейдеров и текстур в памяти. */
  boxMaterial(kind: SurfaceKind, color: number, repeat: number) {
    const key = `${kind}:${color}:${repeat}`;
    let m = this.boxMats.get(key);
    if (!m) {
      m = surfaceMaterial(kind, color, repeat, { roughness: 0.95 });
      this.boxMats.set(key, m);
    }
    return m;
  }

  collide(pos: THREE.Vector3) {
    // AABB-отталкивание от боксов (только если игрок ниже верха)
    for (const b of this.levelDef.boxes) {
      const top = b.pos[1] + b.size[1] / 2;
      const bottom = b.pos[1] - b.size[1] / 2;
      if (pos.y - 1.6 > top - 0.5) continue; // стоим сверху или это ступень (авто-шаг)
      if (pos.y < bottom) continue;
      const dx = pos.x - b.pos[0];
      const dz = pos.z - b.pos[2];
      const px = b.size[0] / 2 + 0.4 - Math.abs(dx);
      const pz = b.size[2] / 2 + 0.4 - Math.abs(dz);
      if (px > 0 && pz > 0) {
        if (px < pz) pos.x = b.pos[0] + Math.sign(dx || 1) * (b.size[0] / 2 + 0.4);
        else pos.z = b.pos[2] + Math.sign(dz || 1) * (b.size[2] / 2 + 0.4);
      }
    }
    for (const d of this.doors) {
      if (d.open) continue;
      const dx = pos.x - d.pos.x; const dz = pos.z - d.pos.z;
      if (Math.abs(dx) < d.size.x / 2 + 0.4 && Math.abs(dz) < d.size.z / 2 + 0.4 && pos.y - 1.6 < d.pos.y + d.size.y / 2) {
        if (Math.abs(dx) > Math.abs(dz)) pos.x = d.pos.x + Math.sign(dx || 1) * (d.size.x / 2 + 0.4);
        else pos.z = d.pos.z + Math.sign(dz || 1) * (d.size.z / 2 + 0.4);
      }
    }
    for (const w of this.breakWalls) {
      if (w.broken) continue;
      const dx = pos.x - w.pos.x; const dz = pos.z - w.pos.z;
      if (Math.abs(dx) < 0.6 && Math.abs(dz) < 1.9) {
        if (Math.abs(dx) > Math.abs(dz)) pos.x = w.pos.x + Math.sign(dx || 1) * 0.6;
        else pos.z = w.pos.z + Math.sign(dz || 1) * 1.9;
      }
    }
    const b = this.levelDef.bounds - 1;
    pos.x = THREE.MathUtils.clamp(pos.x, -b, b);
    pos.z = THREE.MathUtils.clamp(pos.z, -b, b);
  }

  updatePlayer(dt: number) {
    const [dx, dy] = this.input.consumeMouse();
    // некоторые браузеры дают огромный скачок movement при захвате указателя
    const clampDelta = (v: number) => Math.max(-200, Math.min(200, v));
    this.yaw -= clampDelta(dx) * 0.0022;
    this.pitch -= clampDelta(dy) * 0.0022;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -1.4, 1.4);

    // оружие колесом / цифрами
    const wheel = this.input.consumeWheel();
    if (wheel !== 0) {
      const idx = WEAPON_ORDER.indexOf(this.stats.currentWeapon);
      let n = (idx + wheel + WEAPON_ORDER.length) % WEAPON_ORDER.length;
      while (this.stats.weapons[WEAPON_ORDER[n]] <= 0) n = (n + wheel + WEAPON_ORDER.length) % WEAPON_ORDER.length;
      this.stats.currentWeapon = WEAPON_ORDER[n];
      this.updateViewModel();
    }
    for (let i = 0; i < 8; i++) {
      if (this.input.isDown(`Digit${i + 1}`)) {
        const id = WEAPON_ORDER[i];
        if (this.stats.weapons[id] > 0) { this.stats.currentWeapon = id; this.updateViewModel(); }
      }
    }

    const speedBase = this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight') ? 8 : 5;
    const speed = speedBase * (this.speedT > 0 ? 1.5 : 1) * (this.onIce() ? 1.4 : 1);
    const fwd = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const move = new THREE.Vector3();
    if (this.input.isDown('KeyW')) move.add(fwd);
    if (this.input.isDown('KeyS')) move.sub(fwd);
    if (this.input.isDown('KeyD')) move.add(right);
    if (this.input.isDown('KeyA')) move.sub(right);
    // целевая скорость в м/с (без деления на dt — это и был источник NaN)
    if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);

    // сглаживание скорости; на льду — с инерцией
    const accel = 1 - Math.exp(-(this.onIce() ? 2.5 : 14) * dt);
    this.vel.x += (move.x - this.vel.x) * accel;
    this.vel.z += (move.z - this.vel.z) * accel;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // гравитация + прыжок
    const ground = this.getGroundHeight(this.pos.x, this.pos.z) + 1.6;
    if (this.input.isDown('Space') && this.onGround) {
      this.vel.y = 6; this.onGround = false;
    }
    this.vel.y -= 18 * dt;
    this.pos.y += this.vel.y * dt;
    if (this.pos.y <= ground) { this.pos.y = ground; this.vel.y = 0; this.onGround = true; }
    else if (this.pos.y > ground + 0.1) this.onGround = false;

    this.collide(this.pos);
    // страховка: если позиция испортилась (NaN), возвращаем игрока на старт,
    // иначе камера перестаёт рисовать мир (виден только фон)
    if (!Number.isFinite(this.pos.x) || !Number.isFinite(this.pos.y) || !Number.isFinite(this.pos.z)) {
      this.pos.set(this.levelDef.spawn[0], 1.6, this.levelDef.spawn[2]);
      this.vel.set(0, 0, 0);
      this.showMessage('Позиция сброшена на точку старта');
    }
    this.physics.setPlayerPos(this.pos);

    // камера
    this.camera.position.copy(this.pos);
    this.camera.rotation.set(0, 0, 0);
    this.camera.rotateY(this.yaw);
    this.camera.rotateX(this.pitch);
    // покачивание и замах оружия в руках
    const speed01 = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / 5);
    this.updateViewModelAnim(dt, speed01);

    // мана реген
    this.mana = Math.min(this.stats.maxMana, this.mana + 4 * dt);
    // DOT
    if (this.dotTime > 0) {
      this.dotTime -= dt;
      this.hp -= this.dot * dt;
      if (this.dotTime <= 0) this.dot = 0;
    }
    if (this.invisT > 0) this.invisT -= dt;
    if (this.speedT > 0) this.speedT -= dt;
    if (this.attackCd > 0) this.attackCd -= dt;
    if (this.messageT > 0) this.messageT -= dt;

    // опасности
    for (const h of this.levelDef.hazards || []) {
      if (Math.abs(this.pos.x - h.pos[0]) < h.size[0] / 2 && Math.abs(this.pos.z - h.pos[2]) < h.size[2] / 2) {
        if (h.kind === 'poison') { this.dot = 5; this.dotTime = 1; }
        if (h.kind === 'lava') { this.dot = 12; this.dotTime = 1; }
        if (h.kind === 'heal') this.hp = Math.min(this.stats.maxHp, this.hp + 5 * dt);
      }
    }
    // огненный след Маулотавра
    for (const f of this.fireTrail) {
      if (this.pos.distanceTo(f.pos) < 1.2) { this.dot = 5; this.dotTime = 1; }
    }

    if (this.hp <= 0 && !this.dead) {
      this.dead = true;
      this.audio.death();
      this.showMessage('Вы погибли. Нажмите Enter — возродиться.');
    }
  }

  onIce(): boolean {
    for (const h of this.levelDef.hazards || []) {
      if (h.kind === 'ice' && Math.abs(this.pos.x - h.pos[0]) < h.size[0] / 2 && Math.abs(this.pos.z - h.pos[2]) < h.size[2] / 2) return true;
    }
    return false;
  }

  getAimDir(): THREE.Vector3 {
    const dir = new THREE.Vector3(0, 0, -1);
    dir.applyEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    return dir;
  }

  tryAttack() {
    if (this.attackCd > 0 || this.dead || this.paused) return;
    const id = this.stats.currentWeapon;
    const stageDef = getStageDef(this.stats, id);
    if (!stageDef || stageDef.damage <= 0) return;
    if (this.mana < stageDef.manaCost) { this.showMessage('Не хватает маны'); return; }
    this.mana -= stageDef.manaCost;
    this.attackCd = stageDef.cooldown;
    // анимация удара: кулак бьёт поочерёдно, жезл/посох описывает дугу
    this.swingT = id === 'fists' ? 0.3 : 0.38;
    this.swingSide *= -1;

    const origin = this.pos.clone();
    origin.y -= 0.1;
    const dir = this.getAimDir();

    // ближний бой
    if (stageDef.projectileSpeed === 0) {
      this.audio.shoot();
      this.meleeHit(origin, dir, stageDef.damage, stageDef.type, stageDef.aoe, stageDef.dot, stageDef.dotTime);
      return;
    }

    // огненный плевок (конус)
    if (id === 'fists' && stageDef.name === 'Огненный плевок') {
      for (let i = 0; i < 5; i++) {
        const d = dir.clone();
        d.x += (Math.random() - 0.5) * 0.3; d.y += (Math.random() - 0.5) * 0.2; d.z += (Math.random() - 0.5) * 0.3;
        this.projectiles.push(spawnProjectile(this.scene, origin, d, stageDef.projectileSpeed, stageDef.damage, stageDef.type, 'player', { aoe: stageDef.aoe, dot: stageDef.dot, dotTime: stageDef.dotTime }));
      }
      this.audio.magic();
      return;
    }

    // многозарядный арбалет
    if (id === 'crossbow' && stageDef.count) {
      for (let i = 0; i < stageDef.count; i++) {
        const d = dir.clone();
        d.x += (Math.random() - 0.5) * 0.15; d.y += (Math.random() - 0.5) * 0.1;
        this.projectiles.push(spawnProjectile(this.scene, origin, d, stageDef.projectileSpeed, stageDef.damage, stageDef.type, 'player'));
      }
      this.audio.shoot();
      return;
    }

    // артефакт: телепорт врагов + залп
    if (id === 'artifact') {
      this.audio.explosion();
      for (const e of this.enemies) {
        if (isDead(e)) continue;
        if (e.pos.distanceTo(this.pos) < 8) {
          e.pos.x += (Math.random() - 0.5) * 12;
          e.pos.z += (Math.random() - 0.5) * 12;
          damageEnemy(e, stageDef.damage, stageDef.type);
          if (isDead(e)) this.onEnemyKilled(e, id);
        }
      }
      return;
    }

    this.projectiles.push(spawnProjectile(this.scene, origin, dir, stageDef.projectileSpeed, stageDef.damage, stageDef.type, 'player', {
      aoe: stageDef.aoe, dot: stageDef.dot, dotTime: stageDef.dotTime, freeze: stageDef.freeze, chain: stageDef.chain,
    }));
    if (stageDef.type === 'physical') this.audio.shoot(); else this.audio.magic();
  }

  meleeHit(origin: THREE.Vector3, dir: THREE.Vector3, dmg: number, type: MagicType, aoe?: number, dot?: number, dotTime?: number) {
    let hitAny = false;
    for (const e of this.enemies) {
      if (isDead(e)) continue;
      const to = e.pos.clone().sub(origin); to.y = 0;
      const dist = to.length();
      const range = aoe ? aoe + 1 : 2.8;
      if (dist > range) continue;
      to.normalize();
      const dotp = to.dot(new THREE.Vector3(dir.x, 0, dir.z).normalize());
      if (dotp < 0.3 && dist > 1) continue;
      const isHead = e.pos.y + 1.5 > origin.y + 1.2;
      damageEnemy(e, dmg, type, isHead);
      if (dot && dotTime) { e.dot = dot; e.dotTime = dotTime; }
      if (isHead) this.stats.counters.headshots++;
      hitAny = true;
      if (isDead(e)) this.onEnemyKilled(e, this.stats.currentWeapon);
    }
    // по стенам/тотемам/кристаллам
    this.hitObjects(origin, dir, dmg, type, 2.8);
    if (hitAny) this.audio.hit();
  }

  hitObjects(origin: THREE.Vector3, dir: THREE.Vector3, dmg: number, type: MagicType, range: number) {
    // тотемы/кристаллы/стены — проверка по лучу (упрощённо: дистанция до объекта в конусе)
    for (const l of this.levers) {
      if (l.activated) continue;
      if (l.type !== 'G' && l.type !== 'F') continue;
      const to = l.pos.clone().sub(origin);
      const dist = to.length();
      if (dist > range + 4) continue;
      to.normalize();
      if (to.dot(dir) < 0.85) continue;
      if (l.type === 'F') {
        if (l.magic === type) this.activateLever(l, true);
        else this.showMessage(`Нужна магия: ${l.magic}. Подойдёт зелье этой стихии.`);
      } else if (l.type === 'G') {
        l.hp = (l.hp || 30) - dmg;
        this.audio.hit();
        if ((l.hp || 0) <= 0) {
          this.activateLever(l, true);
          this.scene.remove(l.mesh);
        }
      }
    }
    for (const w of this.breakWalls) {
      if (w.broken) continue;
      const to = w.pos.clone().sub(origin);
      if (to.length() > range + 4) continue;
      to.normalize();
      if (to.dot(dir) < 0.8) continue;
      w.hp -= dmg;
      this.audio.hit();
      if (w.hp <= 0) {
        w.broken = true;
        this.scene.remove(w.mesh);
        this.showMessage('Стена разрушена');
        this.audio.explosion();
      }
    }
  }

  activateLever(l: LeverEntity, silent = false) {
    if (l.activated) return;
    l.activated = true;
    this.audio.lever();
    // визуал: повернуть ручку
    l.mesh.rotation.x = 0.3;
    if (!silent) this.showMessage('Рычаг активирован');

    if (l.type === 'B') {
      const expected = l.order || 1;
      if (expected === this.sequenceProgress + 1) {
        this.sequenceProgress++;
        const total = this.levers.filter((x) => x.type === 'B').length;
        if (this.sequenceProgress >= total) {
          this.showMessage('Последовательность верна!');
          // открываем только дверь, которую охраняет эта последовательность
          const target = this.sequenceDoor();
          if (target) for (const d of this.doors) if (d.id === target) this.openDoor(d);
          this.sequenceProgress = 0;
        }
      } else {
        this.showMessage('Последовательность сброшена');
        this.sequenceProgress = 0;
        for (const x of this.levers) if (x.type === 'B') { x.activated = false; x.mesh.rotation.x = 0; }
        return;
      }
    }
    if (l.type === 'C' && l.doorId) {
      const d = this.doors.find((x) => x.id === l.doorId);
      if (d) this.openDoor(d);
    }
    if (l.type === 'F') {
      const total = this.levers.filter((x) => x.type === 'F').length;
      const done = this.levers.filter((x) => x.type === 'F' && x.activated).length;
      this.showMessage(`Кристалл заряжен (${done}/${total})`);
      if (done >= total) {
        // открыть саркофаг/рычаг
        for (const x of this.levers) if (x.type === 'A' && !x.activated && (x.id === 'l4-2' || x.id === 'l6-2')) {
          x.activated = true;
          this.showMessage('Саркофаг открыт! Рычаг доступен.');
        }
        for (const d of this.doors) if (d.id === 'd4-1' || d.id === 'd6-1') this.openDoor(d);
      }
    }
    if (l.type === 'G') {
      const total = this.levers.filter((x) => x.type === 'G').length;
      const done = this.levers.filter((x) => x.type === 'G' && x.activated).length;
      this.showMessage(`Тотем разрушен (${done}/${total})`);
      if (done >= total) for (const d of this.doors) if (d.id === 'd3-1') this.openDoor(d);
    }
    // действие в мире будит стражу: у портала появляются новые монстры
    this.spawnAmbush(2);

    this.updatePortalState();
    this.pushHUD();
  }

  /**
   * Стража у портала: после нажатия рычага/кристалла рядом с порталом появляются враги.
   * Так герою приходится не только дойти до рычага, но и вернуться с боем.
   */
  spawnAmbush(count = 2): number {
    const def = this.levelDef;
    if (!def || def.id === 8) return 0; // на финале стража не нужна
    const pool = [...new Set(def.enemies.map((x) => x.id))].filter((id) => BESTIARY[id] && !BESTIARY[id].flying);
    if (!pool.length) return 0;
    let spawned = 0;
    for (let i = 0; i < count; i++) {
      const id = pool[Math.floor(Math.random() * pool.length)];
      const baseAngle = Math.random() * Math.PI * 2;
      const p = new THREE.Vector3();
      let found = false;
      for (let k = 0; k < 12 && !found; k++) {
        const a = baseAngle + k * 0.7;
        const r = 3.6 + k * 0.5;
        p.set(def.portalPos[0] + Math.cos(a) * r, 0, def.portalPos[2] + Math.sin(a) * r);
        p.y = this.enemyGround(p.x, p.z, 0);
        if (!this.enemyBlocked(p)) found = true;
      }
      if (!found) continue;
      const e = spawnEnemy(this.scene, id, p.clone());
      e.pos.y = this.enemyGround(p.x, p.z, p.y);
      e.state = 'chase';
      e.alerted = true;
      e.mesh.position.copy(e.pos);
      this.enemies.push(e);
      spawned++;
    }
    if (spawned) this.showMessage(`Стража проснулась: у портала ${spawned} новых врага!`);
    return spawned;
  }

  /** Дверь, открываемая последовательностью рычагов (тип B) на текущем уровне. */
  sequenceDoor(): string | null {
    switch (this.levelDef.id) {
      case 3: return 'd3-1';
      case 5: return 'd5-lich';
      case 7: return 'd7-hall';
      default: return null;
    }
  }

  openDoor(d: DoorEntity) {
    d.open = true;
    this.scene.remove(d.mesh);
    this.audio.lever();
  }

  updatePortalState() {
    const total = this.countLeversTotal();
    const done = this.countLeversDone();
    const hasPage = this.stats.pages[this.levelDef.id - 1];
    if (done >= total && hasPage) this.portal.setState('open');
    else if (done >= total) this.portal.setState('lit');
    else this.portal.setState('dormant');
    this.stats.leversDone = done;
    this.stats.leversTotal = total;
  }

  countLeversTotal(): number {
    // считаются только основные рычаги (A/B/C/D/F/G — все, но B считается как 1, F/G как 1)
    const def = this.levelDef;
    if (def.id === 8) return 0; // финал без рычагов
    if (def.id === 3) return 3; // 3 рычага (B как 1 + C)
    if (def.id === 5) return 3; // стена+башня+колонна (B как 1)
    if (def.id === 7) return 3; // B + часовня + триада? упрощённо 3
    if (def.id === 4) return 2;
    if (def.id === 6) return 2;
    if (def.id === 2) return 2;
    if (def.id === 1) return 2;
    return def.levers.length;
  }

  countLeversDone(): number {
    const def = this.levelDef;
    if (def.id === 8) return 0;
    const has = (id: string) => this.levers.find((l) => l.id === id)?.activated;
    const bDone = (prefix: string) => this.levers.filter((l) => l.type === 'B' && l.activated).length >= this.levers.filter((l) => l.type === 'B').length && this.levers.filter((l) => l.type === 'B').length > 0;
    switch (def.id) {
      case 1: return (has('l1-1') ? 1 : 0) + (has('l1-2') ? 1 : 0);
      case 2: return (has('l2-1') ? 1 : 0) + (has('l2-2') ? 1 : 0);
      case 3: return (bDone('l3') ? 1 : 0) + (has('l3-3') ? 1 : 0) + (this.levers.filter((l) => l.type === 'G' && l.activated).length >= 4 ? 1 : 0);
      case 4: return (has('l4-1') ? 1 : 0) + (has('l4-2') ? 1 : 0);
      case 5: return (has('l5-wall') ? 1 : 0) + (has('l5-1') ? 1 : 0) + (has('l5-2') ? 1 : 0);
      case 6: return (has('l6-1') ? 1 : 0) + (has('l6-2') ? 1 : 0);
      case 7: return (bDone('l7') ? 1 : 0) + (has('l7-chapel') ? 1 : 0) + (this.triadBosses.every((b) => isDead(b)) ? 1 : 0);
      default: return 0;
    }
  }

  checkDoors() {
    // двери по рычагам
    const def = this.levelDef;
    if (def.id === 2) {
      const done = this.countLeversDone();
      if (done >= 2) for (const d of this.doors) if (d.id === 'd2-arena') this.openDoor(d);
    }
    if (def.id === 5) {
      if (this.levers.find((l) => l.id === 'l5-wall')?.activated) for (const d of this.doors) if (d.id === 'd5-bridge') this.openDoor(d);
      if (this.levers.find((l) => l.id === 'l5-1')?.activated) for (const d of this.doors) if (d.id === 'd5-yard') this.openDoor(d);
      if (this.levers.find((l) => l.id === 'l5-2')?.activated) for (const d of this.doors) if (d.id === 'd5-dungeon') this.openDoor(d);
      if (isDead(this.bossRef)) for (const d of this.doors) if (d.id === 'd5-treasury') this.openDoor(d);
    }
    if (def.id === 6) {
      if (this.countLeversDone() >= 2) for (const d of this.doors) if (d.id === 'd6-arena') this.openDoor(d);
    }
    if (def.id === 7) {
      if (this.levers.find((l) => l.id === 'l7-chapel')?.activated) for (const d of this.doors) if (d.id === 'd7-throne') this.openDoor(d);
      // двери триады открываются после смерти каждого
      this.triadBosses.forEach((b, i) => {
        if (isDead(b)) {
          const did = `d7-t${i + 1}`;
          for (const d of this.doors) if (d.id === did) this.openDoor(d);
        }
      });
    }
    if (def.id === 8) {
      if (this.koraxDead) for (const d of this.doors) if (d.id === 'd8-altar') this.openDoor(d);
    }
    // плиты
    for (const p of this.plates) {
      const near = this.pos.distanceTo(p.pos) < 1.5;
      if (near && !p.pressed) {
        p.pressed = true;
        this.audio.lever();
        this.showMessage('Плита нажата');
        if (p.doorId) for (const d of this.doors) if (d.id === p.doorId) this.openDoor(d);
        // плита как рычаг (уровень 2)
        const lev = this.levers.find((l) => l.id === 'l2-2');
        if (lev && !lev.activated) this.activateLever(lev);
        // уровень 1: плита открывает водопад
        if (this.levelDef.id === 1) for (const d of this.doors) if (d.id === 'd1-1') this.openDoor(d);
        // уровень 4: плита открывает оазис
        if (this.levelDef.id === 4) for (const d of this.doors) if (d.id === 'd4-1') this.openDoor(d);
      }
    }
  }

  onEnemyKilled(e: Enemy, weapon: WeaponId) {
    this.kills++;
    this.audio.hit();
    // счётчики достижений
    if (weapon === 'fists' || weapon === 'staff') this.stats.counters.meleeKills++;
    if (weapon === 'staff') this.stats.counters.staffKills++;
    if (weapon === 'crossbow') this.stats.counters.crossbowKills++;
    // дроп: аптечки-капсулы, мана, зелья. Боссы и крупные твари дают больше
    const drops = e.isBoss ? 3 : e.maxHp >= 80 ? 2 : Math.random() < 0.55 ? 1 : 0;
    for (let i = 0; i < drops; i++) {
      const r = Math.random();
      const kind = r < 0.45 ? 'health' : r < 0.72 ? 'mana' : 'potion';
      const data = kind === 'potion'
        ? { potion: Math.random() < 0.7 ? 'heal' : Math.random() < 0.5 ? 'firebomb' : 'antidote' }
        : undefined;
      const a = Math.random() * Math.PI * 2;
      const r2 = 0.6 + Math.random() * 1.2;
      this.pickups.push(spawnPickup(this.scene, kind,
        new THREE.Vector3(e.pos.x + Math.cos(a) * r2, 0.55, e.pos.z + Math.sin(a) * r2), data));
    }
    // босс
    if (e.isBoss) {
      this.audio.boss();
      this.showMessage(`Босс повержен: ${e.def.name}!`);
      if (!this.stats.bossKills.includes(e.bossId || '')) this.stats.bossKills.push(e.bossId || '');
      if (weapon === 'fists') this.stats.counters.bossNoOtherWeapon = true;
      // страница с босса
      if (this.levelDef.pageFromBoss && this.levelDef.id !== 8) {
        this.pickups.push(spawnPickup(this.scene, 'page', new THREE.Vector3(e.pos.x, 0.5, e.pos.z), { pageIndex: this.levelDef.id - 1 }));
        this.showMessage('Выпала страница Книги Возвращения!');
      }
      if (e.bossId === 'Korax') {
        this.koraxDead = true;
        this.showMessage('Коракс повержен! Путь к алтарю открыт.');
        // 6 духов
        for (let i = 0; i < 6; i++) {
          const s = spawnProjectile(this.scene, e.pos.clone(), new THREE.Vector3(Math.random() - 0.5, 1, Math.random() - 0.5), 5, 5, 'dark', 'enemy');
          this.projectiles.push(s);
        }
      }
      // триада: страница после всех трёх
      if (e.bossId === 'TriadMage' && this.triadBosses.every((b) => isDead(b))) {
        this.pickups.push(spawnPickup(this.scene, 'page', new THREE.Vector3(e.pos.x, 0.5, e.pos.z), { pageIndex: 6 }));
      }
      saveGame(this.stats);
    }
    const msgs = checkAchievements(this.stats);
    for (const m of msgs) this.showMessage(`Достижение: ${m}`);
    this.updatePortalState();
    this.pushHUD();
  }

  updateEnemies(dt: number) {
    if (this.graceT > 0) {
      // даём осмотреться после перехода/возрождения: враги не атакуют
      this.graceT = Math.max(0, this.graceT - dt);
      for (const e of this.enemies) if (!isDead(e)) e.mesh.position.copy(e.pos);
      this.syncHealthBars();
      return;
    }
    const playerVisible = this.invisT <= 0;
    const deadEnemies: Enemy[] = [];
    for (const e of this.enemies) {
      if (isDead(e)) {
        if (e.bar) { e.bar.group.visible = false; }
        animateDeath(e, dt); // тело падает на бок; исчезает только после этого
        if ((e.deadT || 0) > 3.4) deadEnemies.push(e);
        continue;
      }
      // невидимость: враги не атакуют
      const targetPos = playerVisible ? this.pos : e.home;
      if (e.isBoss) {
        const alive = this.enemies.filter((x) => !x.isBoss && !isDead(x)).length;
        // арена ещё закрыта — босс ждёт за решёткой (ТЗ: арена открывается рычагами/дверью)
        if (this.bossLocked() && !isDead(e)) {
          e.pos.y = this.enemyGround(e.pos.x, e.pos.z, e.pos.y);
          e.mesh.position.copy(e.pos);
          continue;
        }
        // триада: Традуктус лечится, пока живы все трое (как в ТЗ)
        if (e.bossId === 'TriadMage' && e.triadRole === 'Traductus'
          && this.triadBosses.filter((b) => !isDead(b)).length === 3) {
          e.hp = Math.min(e.maxHp, e.hp + 10 * dt);
        }
        updateBoss(e, targetPos, dt, alive, (a) => this.bossAction(a, e));
        // DOT
        if (e.dotTime > 0) { e.dotTime -= dt; e.hp -= e.dot * dt; if (e.hp <= 0) { e.state = 'dead'; this.onEnemyKilled(e, this.stats.currentWeapon); } }
        if (e.freezeTime > 0) e.freezeTime -= dt;
        // проверка смерти
        if (e.hp <= 0 && !isDead(e)) { e.state = 'dead'; this.onEnemyKilled(e, this.stats.currentWeapon); }
        // Виверна: полёт
        if (e.bossId === 'DeathWyvern' && !e.landed) {
          // уже обновлено в updateBoss
        }
        // Коракс фаза 2: волны
        if (e.bossId === 'Korax' && e.phase === 2 && alive === 0 && (e.wavesLeft || 0) > 0) {
          // handled in updateBoss
        }
      } else {
        updateEnemy(e, targetPos, dt,
          (en, dmg, type) => {
            if (this.invisT > 0) return;
            this.hp -= dmg;
            this.audio.hurt();
            this.showMessage(`${en.def.name} бьёт: ${dmg}`);
          },
          (en) => {
            if (this.invisT > 0) return;
            const dir = this.pos.clone().sub(en.pos).normalize();
            this.projectiles.push(spawnProjectile(this.scene, en.pos.clone().add(new THREE.Vector3(0, 1.2, 0)), dir, en.def.projectileSpeed || 14, en.def.damage, en.def.projectileType || 'physical', 'enemy'));
          },
          (en, dir, dist) => this.moveEnemySmart(en, dir, dist)
        );
        if (e.hp <= 0 && !isDead(e)) { e.state = 'dead'; this.onEnemyKilled(e, this.stats.currentWeapon); }
      }
      // пол под ногами: updateEnemy сбрасывает y в 0, а пол уровня — на 0.25
      if (!e.def.flying) {
        e.pos.y = this.enemyGround(e.pos.x, e.pos.z, e.pos.y);
        if (!isDead(e)) e.mesh.position.copy(e.pos);
      }
      // коллизия с боксами (упрощённо: не заходить в стены)
      this.collideEnemy(e);
      // полоса HP босса
      if (e.isBoss && this.bossRef === e) {
        // HUD покажет
      }
    }
    // убираем тела, которые уже отлежались
    if (deadEnemies.length) {
      for (const e of deadEnemies) {
        if (e.bar) { disposeHealthBar(e.bar); e.bar = undefined; }
        this.scene.remove(e.mesh);
        const i = this.enemies.indexOf(e);
        if (i >= 0) this.enemies.splice(i, 1);
        if (this.bossRef === e) this.bossRef = null;
        const ti = this.triadBosses.indexOf(e);
        if (ti >= 0) this.triadBosses.splice(ti, 1);
      }
    }
    this.syncHealthBars();
    // триада щит: пока живы все трое, -50% (уже в damageEnemy)
    // обновление щита триады
    const triadAlive = this.triadBosses.filter((b) => !isDead(b)).length;
    for (const b of this.triadBosses) b.shield = triadAlive === 3 ? 1 : 0;
  }

  /** Дверь арены, за которой ждёт босс (null — арена открыта сразу). */
  bossArenaDoor(): string | null {
    switch (this.levelDef.id) {
      case 2: return 'd2-arena';
      case 5: return 'd5-lich';
      case 6: return 'd6-arena';
      case 7: return 'd7-throne';
      default: return null;
    }
  }

  bossLocked(): boolean {
    const id = this.bossArenaDoor();
    if (!id) return false;
    const d = this.doors.find((x) => x.id === id);
    return !!d && !d.open;
  }

  bars: HealthBar[] = [];
  /** материалы воды/болота — у них анимируется смещение текстуры */
  waterMats: THREE.MeshStandardMaterial[] = [];

  /** Полоски здоровья: создаём/двигаем/скрываем по состоянию врагов. */
  syncHealthBars() {
    for (const e of this.enemies) {
      if (isDead(e)) continue;
      const ratio = e.maxHp > 0 ? e.hp / e.maxHp : 1;
      const dist = e.pos.distanceTo(this.pos);
      const show = dist < (e.isBoss ? 45 : 22) && (ratio < 0.999 || !!e.isBoss);
      if (!e.bar) {
        if (!show) continue;
        // высота модели — чтобы полоска висела над головой, а не внутри тела
        const box = new THREE.Box3().setFromObject(e.mesh);
        const h = Math.max(1, Math.min(6, box.max.y - Math.min(0, box.min.y)));
        e.bar = createHealthBar(h, !!e.isBoss);
        this.scene.add(e.bar.group);
      }
      const bar = e.bar;
      bar.group.visible = show && dist < (e.isBoss ? 60 : 34);
      bar.group.position.set(e.mesh.position.x, e.mesh.position.y + bar.offsetY, e.mesh.position.z);
      setHealthBarRatio(bar, ratio);
    }
  }

  /** Стоит ли игрок в геометрии (радиус 0.45, рост 1.7). */
  playerBlockedAt(p: THREE.Vector3): boolean {
    const feet = p.y - 1.6;
    for (const b of this.levelDef.boxes) {
      const top = b.pos[1] + b.size[1] / 2;
      const bottom = b.pos[1] - b.size[1] / 2;
      if (feet > top - 0.15) continue;
      if (feet + 1.7 < bottom) continue;
      if (Math.abs(p.x - b.pos[0]) < b.size[0] / 2 + 0.45 && Math.abs(p.z - b.pos[2]) < b.size[2] / 2 + 0.45) return true;
    }
    return false;
  }

  /** Если точка появления внутри стены — ищем ближайшее свободное место по спирали. */
  unstick() {
    if (!this.playerBlockedAt(this.pos)) return;
    const base = this.pos.clone();
    for (let r = 0.5; r <= 9; r += 0.5) {
      for (let a = 0; a < 24; a++) {
        const th = (a / 24) * Math.PI * 2;
        const p = new THREE.Vector3(base.x + Math.cos(th) * r, base.y, base.z + Math.sin(th) * r);
        p.y = this.getGroundHeight(p.x, p.z) + 1.6;
        if (!this.playerBlockedAt(p)) {
          this.pos.copy(p);
          this.showMessage('Точка появления освобождена');
          return;
        }
      }
    }
  }

  /** Высота пола под врагом: ступени до 0.6 м он «переступает», высокие боксы — нет. */
  enemyGround(x: number, z: number, feetY: number): number {
    let g = 0;
    for (const b of this.levelDef.boxes) {
      const top = b.pos[1] + b.size[1] / 2;
      if (top > feetY + 0.6) continue;
      if (Math.abs(x - b.pos[0]) < b.size[0] / 2 && Math.abs(z - b.pos[2]) < b.size[2] / 2) g = Math.max(g, top);
    }
    return g;
  }

  /** Точка занята стеной/закрытой дверью? Радиус врага — 0.45 м. */
  enemyBlocked(pos: THREE.Vector3, flying = false): boolean {
    if (flying) return false; // летающие враги проходят над геометрией
    const top0 = pos.y;
    for (const b of this.levelDef.boxes) {
      const top = b.pos[1] + b.size[1] / 2;
      const bottom = b.pos[1] - b.size[1] / 2;
      // пол под ногами (и низкие ступени) препятствием не считаем:
      // иначе все враги «застревали» в главном боксе-полу уровня
      if (top0 + 0.4 >= top) continue;
      if (top0 + 1.6 < bottom) continue;
      if (Math.abs(pos.x - b.pos[0]) < b.size[0] / 2 + 0.45 && Math.abs(pos.z - b.pos[2]) < b.size[2] / 2 + 0.45) return true;
    }
    for (const d of this.doors) {
      if (d.open) continue;
      if (Math.abs(pos.x - d.pos.x) < d.size.x / 2 + 0.45 && Math.abs(pos.z - d.pos.z) < d.size.z / 2 + 0.45) return true;
    }
    return false;
  }

  /**
   * Движение врага с обходом препятствий: если прямой шаг упирается в стену,
   * пробуем отвернуть (сначала на 30°, потом сильнее). Без этого враги
   * «застревали» в стенах, упираясь в них лбом.
   */
  moveEnemySmart(e: Enemy, dir: THREE.Vector3, dist: number) {
    if (e.def.flying) { e.pos.addScaledVector(dir, dist); return; }
    const start = e.pos.clone();
    const inside = this.enemyBlocked(start);
    const angles = inside ? [0] : [0, 0.5, -0.5, 1.0, -1.0, 1.5, -1.5, 2.1, -2.1];
    const cos = Math.cos, sin = Math.sin;
    for (const a of angles) {
      const dx = dir.x * cos(a) - dir.z * sin(a);
      const dz = dir.x * sin(a) + dir.z * cos(a);
      const next = new THREE.Vector3(start.x + dx * dist, start.y, start.z + dz * dist);
      const bd = this.levelDef.bounds - 1.5;
      if (Math.abs(next.x) > bd || Math.abs(next.z) > bd) continue;
      if (!this.enemyBlocked(next)) {
        e.pos.copy(next);
        e.stuckT = 0;
        return;
      }
    }
    // совсем зажало: отходим назад, чтобы не «втискиваться» в геометрию
    e.stuckT = (e.stuckT || 0) + dist;
    if (e.stuckT > 1.2) {
      const back = new THREE.Vector3(start.x - dir.x * dist, start.y, start.z - dir.z * dist);
      if (!this.enemyBlocked(back)) e.pos.copy(back);
      e.stuckT = 0;
    }
  }

  collideEnemy(e: Enemy) {
    if (e.def.flying) {
      const fb = this.levelDef.bounds - 1;
      e.pos.x = THREE.MathUtils.clamp(e.pos.x, -fb, fb);
      e.pos.z = THREE.MathUtils.clamp(e.pos.z, -fb, fb);
      return;
    }
    // отступ чуть больше, чем в enemyBlocked (0.45), иначе враг «выдавлен»
    // ровно на границу и снова считается стоящим в стене
    // закрытые двери держат и врагов
    for (const d of this.doors) {
      if (d.open) continue;
      if (e.pos.y - 0.5 > d.pos.y + d.size.y / 2) continue;
      const dx = e.pos.x - d.pos.x; const dz = e.pos.z - d.pos.z;
      if (Math.abs(dx) < d.size.x / 2 + 0.5 && Math.abs(dz) < d.size.z / 2 + 0.5) {
        if (Math.abs(dx) > Math.abs(dz)) e.pos.x = d.pos.x + Math.sign(dx || 1) * (d.size.x / 2 + 0.5);
        else e.pos.z = d.pos.z + Math.sign(dz || 1) * (d.size.z / 2 + 0.5);
      }
    }
    for (const b of this.levelDef.boxes) {
      const top = b.pos[1] + b.size[1] / 2;
      const bottom = b.pos[1] - b.size[1] / 2;
      // стоим на этом боксе или он ниже нас — не сталкиваем
      if (e.pos.y + 0.5 >= top) continue;
      if (e.pos.y + 1.6 < bottom) continue;
      const dx = e.pos.x - b.pos[0]; const dz = e.pos.z - b.pos[2];
      if (Math.abs(dx) < b.size[0] / 2 + 0.5 && Math.abs(dz) < b.size[2] / 2 + 0.5) {
        if (Math.abs(dx) > Math.abs(dz)) e.pos.x = b.pos[0] + Math.sign(dx || 1) * (b.size[0] / 2 + 0.5);
        else e.pos.z = b.pos[2] + Math.sign(dz || 1) * (b.size[2] / 2 + 0.5);
      }
    }
    const bd = this.levelDef.bounds - 1;
    e.pos.x = THREE.MathUtils.clamp(e.pos.x, -bd, bd);
    e.pos.z = THREE.MathUtils.clamp(e.pos.z, -bd, bd);
  }

  bossAction(a: BossAction, e: Enemy) {
    const origin = e.pos.clone(); origin.y += 1.5;
    // босс тоже «живой»: замах/удар/колдовство видны по модели
    if (a.kind === 'melee' || a.kind === 'charge' || a.kind === 'breath') {
      e.attackDur = 0.6; e.attackT = 0.6;
    } else if (a.kind === 'shoot' || a.kind === 'fan' || a.kind === 'wave' || a.kind === 'meteor') {
      e.attackDur = 0.8; e.attackT = 0.8;
    }
    if (a.kind === 'melee') {
      if (this.pos.distanceTo(e.pos) < 3) { this.hp -= a.dmg || 15; this.audio.hurt(); }
    } else if (a.kind === 'shoot') {
      const dir = this.pos.clone().sub(origin).normalize();
      this.projectiles.push(spawnProjectile(this.scene, origin, dir, 16, a.dmg || 15, a.type || 'dark', 'enemy'));
    } else if (a.kind === 'charge') {
      // рывок: быстро к игроку + огненный след
      const dir = this.pos.clone().sub(e.pos); dir.y = 0; dir.normalize();
      e.pos.addScaledVector(dir, 6);
      this.fireTrail.push({ pos: e.pos.clone(), t: 5 });
      if (this.pos.distanceTo(e.pos) < 2.5) { this.hp -= a.dmg || 20; this.dot = 5; this.dotTime = 3; this.audio.hurt(); }
      this.audio.explosion();
    } else if (a.kind === 'meteor') {
      // метеор в игрока
      const target = this.pos.clone();
      const dir = target.clone().sub(origin).normalize();
      this.projectiles.push(spawnProjectile(this.scene, origin, dir, 18, a.dmg || 12, a.type || 'fire', 'enemy', { aoe: 3 }));
    } else if (a.kind === 'breath') {
      const dir = this.pos.clone().sub(origin).normalize();
      for (let i = 0; i < 4; i++) {
        const d = dir.clone(); d.x += (Math.random() - 0.5) * 0.4; d.y += (Math.random() - 0.5) * 0.2;
        this.projectiles.push(spawnProjectile(this.scene, origin, d, 14, 8, 'fire', 'enemy', { aoe: 1.5 }));
      }
      this.audio.magic();
    } else if (a.kind === 'fan') {
      const base = this.pos.clone().sub(origin).normalize();
      for (let i = 0; i < (a.count || 6); i++) {
        const d = base.clone();
        d.x += (i - 2.5) * 0.12;
        this.projectiles.push(spawnProjectile(this.scene, origin, d, 20, a.dmg || 10, a.type || 'dark', 'enemy'));
      }
      this.audio.shoot();
    } else if (a.kind === 'summon') {
      const ids = e.bossId === 'IronLich' ? ['Revenant', 'Revenant'] : e.bossId === 'Heresiarch' ? ['DarkBishop', 'DarkBishop'] : ['Stalker', 'Ettin'];
      for (const id of ids) {
        const p = e.pos.clone(); p.x += (Math.random() - 0.5) * 6; p.z += (Math.random() - 0.5) * 6;
        this.enemies.push(spawnEnemy(this.scene, id, p));
      }
      this.showMessage('Босс призывает подкрепление!');
    } else if (a.kind === 'teleport') {
      const pts = e.bossId === 'Korax' ? [[-8, -10], [8, -10], [-8, -14], [8, -14], [0, -6]] : [[-6, -16], [6, -16], [0, -12], [0, -20]];
      const pt = pts[Math.floor(Math.random() * pts.length)];
      e.pos.set(pt[0], 0, pt[1]);
      this.audio.magic();
    } else if (a.kind === 'wave') {
      const wave = ['Ettin', 'CentaurArcher', 'Stalker', 'Ophidian'];
      for (let i = 0; i < 3; i++) {
        const p = new THREE.Vector3((Math.random() - 0.5) * 16, 0, -10 + (Math.random() - 0.5) * 8);
        this.enemies.push(spawnEnemy(this.scene, wave[i % wave.length], p));
      }
      this.showMessage('Коракс призывает волны врагов!');
    }
  }

  updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.life -= dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      let dead = p.life <= 0;
      const pos = p.mesh.position;

      // стены
      for (const b of this.levelDef.boxes) {
        if (Math.abs(pos.x - b.pos[0]) < b.size[0] / 2 && Math.abs(pos.z - b.pos[2]) < b.size[2] / 2 && pos.y > b.pos[1] - b.size[1] / 2 && pos.y < b.pos[1] + b.size[1] / 2) {
          if (p.aoe) this.explode(pos, p);
          dead = true; break;
        }
      }
      if (dead) { this.scene.remove(p.mesh); this.projectiles.splice(i, 1); continue; }

      if (p.owner === 'player') {
        // по врагам
        for (const e of this.enemies) {
          if (isDead(e)) continue;
          const d = pos.distanceTo(e.pos.clone().add(new THREE.Vector3(0, 1, 0)));
          if (d < 1.2) {
            // Виверна: крылья/грудь
            if (e.bossId === 'DeathWyvern' && !e.landed) {
              e.wingHits = (e.wingHits || 0) + 1;
              if ((e.wingHits || 0) >= 3) { e.landed = true; this.showMessage('Виверна приземлилась! Бейте в грудь.'); }
            }
            const isHead = pos.y > e.pos.y + 1.5;
            damageEnemy(e, p.damage, p.type, isHead);
            if (isHead) this.stats.counters.headshots++;
            if (p.dot) { e.dot = p.dot; e.dotTime = p.dotTime || 3; }
            if (p.freeze) { e.freezeTime = p.freeze; this.audio.freeze(); }
            if (p.chain) {
              // цепная молния
              for (const e2 of this.enemies) {
                if (e2 === e || isDead(e2)) continue;
                if (e2.pos.distanceTo(e.pos) < 5) damageEnemy(e2, p.damage * 0.6, p.type);
              }
            }
            if (p.aoe) this.explode(pos, p);
            this.audio.hit();
            if (isDead(e)) this.onEnemyKilled(e, this.stats.currentWeapon);
            dead = true; break;
          }
        }
        if (!dead) {
          // по тотемам/кристаллам/стенам
          const before = this.levers.filter((l) => l.activated).length;
          this.hitObjects(pos, p.vel.clone().normalize(), p.damage, p.type, 1.5);
          // hitObjects использует origin=pos, dir — ок
          if (this.levers.filter((l) => l.activated).length > before) dead = true;
          // стены
          for (const w of this.breakWalls) {
            if (w.broken) continue;
            if (pos.distanceTo(w.pos) < 1.5) {
              w.hp -= p.damage;
              if (w.hp <= 0) { w.broken = true; this.scene.remove(w.mesh); this.showMessage('Стена разрушена'); }
              dead = true; break;
            }
          }
        }
      } else {
        // по игроку
        if (pos.distanceTo(this.pos) < 1.0) {
          this.hp -= p.damage;
          if (p.type === 'acid') { this.dot = 5; this.dotTime = 3; }
          if (p.type === 'fire') { this.dot = 5; this.dotTime = 3; }
          if (p.aoe) this.explode(pos, p);
          this.audio.hurt();
          dead = true;
        }
      }
      if (dead) { this.scene.remove(p.mesh); this.projectiles.splice(i, 1); }
    }
    // огненный след / кислота
    for (let i = this.fireTrail.length - 1; i >= 0; i--) {
      this.fireTrail[i].t -= dt;
      if (this.fireTrail[i].t <= 0) this.fireTrail.splice(i, 1);
    }
    for (let i = this.acidPools.length - 1; i >= 0; i--) {
      this.acidPools[i].t -= dt;
      for (const e of this.enemies) {
        if (isDead(e)) continue;
        if (e.pos.distanceTo(this.acidPools[i].pos) < 2) { e.hp -= this.acidPools[i].dmg * dt; if (e.hp <= 0 && !isDead(e)) { e.state = 'dead'; this.onEnemyKilled(e, this.stats.currentWeapon); } }
      }
      if (this.acidPools[i].t <= 0) this.acidPools.splice(i, 1);
    }
  }

  explode(pos: THREE.Vector3, p: Projectile) {
    this.audio.explosion();
    for (const e of this.enemies) {
      if (isDead(e)) continue;
      if (e.pos.distanceTo(pos) < (p.aoe || 2)) {
        damageEnemy(e, p.damage * 0.7, p.type);
        if (isDead(e)) this.onEnemyKilled(e, this.stats.currentWeapon);
      }
    }
    if (p.owner === 'enemy' && this.pos.distanceTo(pos) < (p.aoe || 2)) {
      this.hp -= p.damage * 0.5;
    }
  }

  updatePickups() {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      if (pk.taken) continue;
      pk.mesh.rotation.y += 0.02;
      pk.mesh.position.y += Math.sin(performance.now() * 0.003 + i) * 0.002;
      // расстояние по горизонтали: центр камеры выше предметов на ~1.9 м,
      // поэтому старый distanceTo() делал страницы физически недосягаемыми
      const dx = this.pos.x - pk.mesh.position.x;
      const dz = this.pos.z - pk.mesh.position.z;
      const dy = Math.abs(this.pos.y - pk.mesh.position.y);
      if (dx * dx + dz * dz < 1.7 * 1.7 && dy < 2.6) {
        pk.taken = true;
        this.scene.remove(pk.mesh);
        this.pickups.splice(i, 1);
        this.collect(pk);
      }
    }
  }

  collect(pk: Pickup) {
    if (pk.kind === 'page') {
      const idx = pk.data?.pageIndex ?? (this.levelDef.id - 1);
      this.stats.pages[idx] = true;
      this.audio.page();
      this.showMessage(`Найдена страница ${idx + 1}!`);
      // 5-й слот зелий после страницы 7
      if (idx === 6 && this.stats.potions.length === 4) {
        this.stats.potions.push('heal');
        this.showMessage('Открыт 5-й слот зелий!');
      }
      this.updatePortalState();
      saveGame(this.stats);
    } else if (pk.kind === 'potion') {
      const pot = pk.data?.potion || 'heal';
      this.stats.potionCounts[pot as PotionId] = (this.stats.potionCounts[pot as PotionId] || 0) + 1;
      this.audio.pickup();
      this.showMessage(`Зелье: ${pot}`);
    } else if (pk.kind === 'health') {
      this.hp = Math.min(this.stats.maxHp, this.hp + 30);
      this.audio.pickup();
    } else if (pk.kind === 'mana') {
      this.mana = Math.min(this.stats.maxMana, this.mana + 40);
      this.audio.pickup();
    } else if (pk.kind === 'find') {
      const findId = pk.data?.findId;
      const label = pk.data?.label || findId;
      const res = applyFind(this.stats, findId);
      this.audio.page();
      this.showMessage(`Найдено: ${label}${res ? ' — ' + res : ''}`);
      this.updateViewModel();
      saveGame(this.stats);
    }
    this.pushHUD();
  }

  updateInteract() {
    this.interact = '';
    // рычаги
    for (const l of this.levers) {
      if (l.activated) continue;
      if (l.type === 'G' || l.type === 'F') continue; // бьются, не E
      if (this.pos.distanceTo(l.pos) < 2.5) {
        this.interact = `E — рычаг (${l.type})`;
        if (this.input.isDown('KeyE')) this.activateLever(l);
        return;
      }
    }
    // портал
    if (this.pos.distanceTo(this.portal.pos) < 3) {
      const total = this.countLeversTotal();
      const done = this.countLeversDone();
      const hasPage = !!this.stats.pages[this.levelDef.id - 1];
      this.interact = this.levelDef.id === 8
        ? 'E — алтарь'
        : done >= total && hasPage
          ? 'E — войти в портал'
          : `Портал спит: рычаги ${done}/${total}${hasPage ? '' : ' · нет страницы'}`;
      if (this.input.isDown('KeyE')) this.tryPortal();
      return;
    }
    // зелье Q
    if (this.input.isDown('KeyQ')) this.usePotion();
  }

  tryPortal() {
    const def = this.levelDef;
    if (def.id === 8) {
      // алтарь
      if (!this.koraxDead) { this.showMessage('Алтарь закрыт. Победите Коракса.'); return; }
      // страница 8 уже лежит на алтаре — не выпадает с босса
      if (!this.stats.pages[7]) {
        this.stats.pages[7] = true;
        saveGame(this.stats);
        this.showMessage('На алтаре лежит страница 8 — последняя страница Книги Возвращения.');
      }
      this.altarOpened = true;
      this.pushHUD();
      this.onAltar?.();
      return;
    }
    const total = this.countLeversTotal();
    const done = this.countLeversDone();
    const hasPage = this.stats.pages[def.id - 1];
    if (done < total) { this.showMessage(`Портал спит. Рычаги: ${done}/${total}`); return; }
    if (!hasPage) {
      this.showMessage('Портал нестабилен. Не хватает страницы Книги Возвращения');
      this.audio.portal();
      // выброс игрока
      this.pos.set(def.spawn[0], 1.6, def.spawn[2]);
      return;
    }
    // переход
    this.audio.portal();
    this.stats.level = def.id + 1;
    this.stats.hp = Math.min(this.stats.maxHp, this.hp + 30);
    this.stats.mana = Math.min(this.stats.maxMana, this.mana + 30);
    saveGame(this.stats);
    this.showMessage(`Уровень пройден: ${def.name}!`);
    if (def.id >= 8) { this.onLevelComplete?.(); return; }
    this.loadLevel(def.id + 1);
  }

  usePotion() {
    // первое доступное зелье с count>0
    for (const p of this.stats.potions) {
      if ((this.stats.potionCounts[p] || 0) > 0) {
        this.stats.potionCounts[p]--;
        this.audio.potion();
        if (p === 'heal') this.hp = Math.min(this.stats.maxHp, this.hp + 40);
        else if (p === 'acid') {
          const dir = this.getAimDir();
          this.projectiles.push(spawnProjectile(this.scene, this.pos.clone(), dir, 18, 8, 'acid', 'player', { dot: 5, dotTime: 5, aoe: 2 }));
        } else if (p === 'firebomb') {
          const dir = this.getAimDir();
          this.projectiles.push(spawnProjectile(this.scene, this.pos.clone(), dir, 20, 25, 'fire', 'player', { aoe: 3 }));
        } else if (p === 'antidote') { this.dot = 0; this.dotTime = 0; }
        else if (p === 'speed') this.speedT = 10;
        else if (p === 'invis') this.invisT = 8;
        else if (p === 'holy') {
          for (const e of this.enemies) if (e.pos.distanceTo(this.pos) < 6) { damageEnemy(e, 30, 'holy'); if (isDead(e)) this.onEnemyKilled(e, this.stats.currentWeapon); }
        }
        this.pushHUD();
        return;
      }
    }
    this.showMessage('Нет зелий');
  }

  loop = () => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    // dt не должен быть 0: иначе деление на него давало NaN и камера «умирала»
    const dt = Math.min(Math.max(this.clock.getDelta(), 1e-4), 0.05);
    if (!this.paused && !this.dead) {
      this.updatePlayer(dt);
      if (this.input.mouseDown) this.tryAttack();
      this.updateEnemies(dt);
      this.updateProjectiles(dt);
      this.updatePickups();
      this.checkDoors();
      this.updateInteract();
      this.portal.update(dt);
      // песчаная буря (уровень 4)
      if (this.levelDef.id === 4 && Math.random() < dt * 0.1) {
        this.sandstormT = 10;
        this.showMessage('Песчаная буря! Видимость снижена.');
      }
      if (this.sandstormT > 0) {
        this.sandstormT -= dt;
        const fog = this.scene.fog as THREE.FogExp2 | null;
        if (fog && 'density' in fog) fog.density = 0.05;
        if (this.sandstormT <= 0 && fog && 'density' in fog) fog.density = this.levelDef.fogDensity;
      }
      // вода и болото «текут»
      for (const m of this.waterMats) {
        if (!m.map) continue;
        m.map.offset.x = (m.map.offset.x + dt * 0.02) % 1;
        m.map.offset.y = (m.map.offset.y + dt * 0.01) % 1;
      }
      // факелы мерцают
      for (const t of this.torches) t.intensity = 1.3 + Math.random() * 0.4;
      this.physics.step();
    }
    this.renderer.render(this.scene, this.camera);
    this.pushHUD();
  };

  private lastHudPush = 0;

  /** HUD обновляем не чаще 12 раз в секунду: иначе React перерисовывается в каждом кадре
   *  и управление начинает «залипать». force — для важных событий (смерть, новый уровень). */
  pushHUD(force = false) {
    const now = performance.now();
    if (!force && now - this.lastHudPush < 80) return;
    this.lastHudPush = now;
    const stage = this.stats.weapons[this.stats.currentWeapon] || 0;
    const stageDef = getStageDef(this.stats, this.stats.currentWeapon);
    const boss = this.bossRef && !isDead(this.bossRef) ? { name: this.bossRef.def.name, hp: this.bossRef.hp, maxHp: this.bossRef.maxHp } : this.triadBosses.find((b) => !isDead(b)) ? { name: 'Триада магов', hp: this.triadBosses.reduce((s, b) => s + Math.max(0, b.hp), 0), maxHp: 600 } : null;
    this.onHUD({
      hp: Math.max(0, Math.round(this.hp)), maxHp: this.stats.maxHp,
      mana: Math.round(this.mana), maxMana: this.stats.maxMana,
      level: this.levelDef.id, levelName: this.levelDef.name,
      leversDone: this.countLeversDone(), leversTotal: this.countLeversTotal(),
      pages: [...this.stats.pages],
      weapon: this.stats.currentWeapon, weaponStage: stage, weaponName: stageDef?.name || '—',
      potions: [...this.stats.potions], potionCounts: { ...this.stats.potionCounts },
      message: this.messageT > 0 ? this.message : '',
      messageT: this.messageT,
      interact: this.interact,
      boss,
      kills: this.kills,
      paused: this.paused, dead: this.dead,
      altarOpen: this.altarOpened,
      ending: this.stats.ending || null,
      pageCount: this.stats.pages.filter(Boolean).length,
      locked: this.input.locked,
    });
  }

  setPaused(p: boolean) { this.paused = p; this.pushHUD(true); }
  setStats(s: PlayerStats) { this.stats = s; this.hp = s.hp; this.mana = s.mana; this.updateViewModel(); this.pushHUD(); }
  respawn() {
    this.hp = this.stats.maxHp; this.mana = this.stats.maxMana;
    this.dead = false;
    this.loadLevel(this.levelDef.id);
  }
  destroy() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.onResize);
    this.input.dispose();
    this.audio.close();
    // освобождаем GPU-ресурсы и убираем канвас из DOM
    this.scene?.traverse((o) => {
      if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as any)?.dispose?.(); }
    });
    this.renderer.dispose();
    this.renderer.domElement.remove();
    this.physics.dispose();
    this.viewModel = null;
  }
}

/** состояние «мёртв» без сужения типа EnemyState в TS */
function isDead(e: Enemy | null | undefined): boolean {
  return !e || e.state === 'dead';
}
