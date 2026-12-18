// Процедурные low-poly модели (без внешних ассетов)
import * as THREE from 'three';
import { grainMaterial } from './textures';

function mat(color: number, opts: Partial<THREE.MeshStandardMaterialParameters> = {}) {
  // процедурное зерно + нормали: убирают «пластиковую» гладкость всех моделей
  return grainMaterial(color, { roughness: 0.85, metalness: 0.05, ...opts });
}

/** Материал с крупной фактурой (дерево, камень, металл, кость) для корпусов и реквизита. */
export { grainMaterial, surfaceMaterial } from './textures';

function box(w: number, h: number, d: number, color: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function cyl(rt: number, rb: number, h: number, color: number, x = 0, y = 0, z = 0, seg = 10) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function sph(r: number, color: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

function cone(r: number, h: number, color: number, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 10), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

// ============ Артикулированные модели монстров ============
// Каждая модель — иерархия «суставов» (бедро → колено, плечо → локоть, шея),
// поэтому враги могут идти ногами, махать руками и падать по-человечески.

export interface Rig {
  /** корпус: покачивание при ходьбе и наклон при падении */
  body: THREE.Group;
  hipL?: THREE.Group;
  hipR?: THREE.Group;
  kneeL?: THREE.Group;
  kneeR?: THREE.Group;
  /** задние ноги четвероногих (кентавр) */
  hipBL?: THREE.Group;
  hipBR?: THREE.Group;
  kneeBL?: THREE.Group;
  kneeBR?: THREE.Group;
  armL?: THREE.Group;
  armR?: THREE.Group;
  elbowL?: THREE.Group;
  elbowR?: THREE.Group;
  head?: THREE.Group;
  /** сегменты хвоста/полы плаща — для волнообразного движения */
  tail?: THREE.Group[];
  /** крылья (виверна): взмахи */
  wings?: THREE.Group[];
}

function pivot(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  return g;
}

function part(w: number, h: number, d: number, color: number, y = 0, z = 0, x = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function spherePart(r: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Капсула — органичная конечность (вместо «палки-коробки»). */
function capsule(r: number, len: number, color: number, x = 0, y = 0, z = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 4, 8), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

/** Конусный торс/юбка — сглаженный силуэт вместо прямоугольника. */
function taper(rTop: number, rBottom: number, h: number, color: number, x = 0, y = 0, z = 0, seg = 8): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, seg, 1), mat(color));
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function eye(x: number, y: number, z: number, color = 0xff5522, r = 0.035): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 6), new THREE.MeshStandardMaterial({
    color, emissive: color, emissiveIntensity: 1.4, roughness: 0.3,
  }));
  m.position.set(x, y, z);
  return m;
}

interface HumanoidOpts {
  skin: number;
  cloth: number;
  armor?: number;
  /** высота в метрах: 1.8 — базовый человек */
  height?: number;
  /** ширина корпуса */
  bulk?: number;
  /** наклон вперёд (горб) */
  hunch?: number;
  heads?: 1 | 2;
  horns?: boolean;
  skeletal?: boolean;
  robe?: boolean;
  weapon?: 'club' | 'axe' | 'sword' | 'bow' | 'staff' | 'none';
  /** хвост из сегментов вместо ног (змеелюди) */
  tailSegments?: number;
  eyeColor?: number;
  /** цвет плаща/накидки */
  cape?: number;
  /** множитель размера головы (крупным тварям голова иначе теряется в корпусе) */
  headScale?: number;
}

/** Гуманоид с суставами: ноги, руки, голова, опционально оружие/рога/хвост. */
function humanoid(o: HumanoidOpts): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const k = (o.height ?? 1.8) / 1.8;
  const bulk = (o.bulk ?? 1) * k;
  const cloth = o.cloth;
  const skin = o.skin;
  const armor = o.armor ?? o.cloth;
  const limbW = o.skeletal ? 0.075 : 0.13;

  // таз и корпус: сглаженные формы, чтобы силуэт не был «кубом»
  const pelvis = taper(0.2 * bulk, 0.17 * bulk, 0.24 * k, cloth, 0, 0.97 * k, 0);
  pelvis.rotation.x = Math.PI / 2;
  body.add(pelvis);
  const torso = taper(0.25 * bulk, 0.19 * bulk, 0.52 * k, cloth, 0, 1.28 * k, 0);
  torso.rotation.x = o.hunch ?? 0;
  body.add(torso);
  // пояс
  body.add(taper(0.21 * bulk, 0.22 * bulk, 0.07 * k, 0x2a2620, 0, 1.06 * k, 0));
  if (!o.skeletal) {
    // нагрудник + наплечники — силуэт «воина», а не коробки
    const chest = taper(0.24 * bulk, 0.21 * bulk, 0.26 * k, armor, 0, 1.4 * k, 0.02);
    chest.rotation.x = (o.hunch ?? 0) * 0.6;
    body.add(chest);
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.085 * bulk, 10, 7, 0, Math.PI * 2, 0, Math.PI / 1.7), mat(armor));
      pad.position.set(side * 0.25 * bulk, 1.5 * k, 0);
      pad.scale.set(1.05, 0.72, 1.05);
      pad.castShadow = true;
      body.add(pad);
    }
    // короткий плащ/накидка сзади (part(w,h,d,color,y,z,x))
    const cape = part(0.34 * bulk, 0.52 * k, 0.04, o.cape ?? 0x2e2a24, 1.2 * k, -0.15 * bulk);
    cape.rotation.x = -0.12;
    body.add(cape);
  } else {
    // рёбра скелета
    for (let i = 0; i < 3; i++) body.add(part(0.34 * bulk, 0.035 * k, 0.22 * bulk, 0xe8e4d8, (1.18 + i * 0.09) * k));
    body.add(capsule(0.03 * bulk, 0.4 * k, 0xe8e4d8, 0, 1.3 * k));  // позвоночник
  }

  // голова (или две)
  const hk = k * (o.headScale ?? 1);
  const headPivot = pivot(0, 1.62 * k, 0);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14 * hk, 1), mat(skin));
  skull.scale.set(0.95, 1.05, 1);
  skull.position.set(0, 0.14 * hk, 0.01);
  skull.castShadow = true;
  headPivot.add(skull);
  // шея: чтобы голова не «парила» над плечами
  headPivot.add(capsule(0.055 * hk, 0.12 * k, o.skeletal ? 0xe8e4d8 : skin, 0, -0.06 * k));
  headPivot.add(part(0.12 * hk, 0.055 * hk, 0.12 * hk, skin, 0.06 * hk, 0.02 * hk));  // челюсть
  headPivot.add(part(0.17 * hk, 0.028 * hk, 0.09 * hk, 0x1a1a1a, 0.19 * hk, 0.06 * hk)); // надбровье
  headPivot.add(eye(-0.062 * hk, 0.155 * hk, 0.135 * hk, o.eyeColor ?? 0xff5522, 0.035 * Math.max(1, hk * 0.85)));
  headPivot.add(eye(0.062 * hk, 0.155 * hk, 0.135 * hk, o.eyeColor ?? 0xff5522, 0.035 * Math.max(1, hk * 0.85)));
  if (o.horns) {
    const h1 = new THREE.Mesh(new THREE.ConeGeometry(0.05 * hk, 0.26 * hk, 6), mat(0x2a2a2a));
    h1.position.set(-0.1 * hk, 0.3 * hk, 0); h1.rotation.z = 0.4;
    const h2 = h1.clone(); h2.position.x = 0.1 * hk; h2.rotation.z = -0.4;
    headPivot.add(h1, h2);
  }
  body.add(headPivot);
  if ((o.heads ?? 1) === 2) {
    const second = headPivot.clone();
    second.position.set(0.17 * hk, 1.58 * k, 0);
    second.rotation.z = -0.15;
    body.add(second);
  }

  // руки: плечо → локоть → кисть
  const makeArm = (side: 1 | -1) => {
    const shoulder = pivot(side * (0.28 * bulk + 0.04), 1.5 * k, 0);
    shoulder.add(capsule(limbW * 0.62, 0.24 * k, o.skeletal ? 0xe8e4d8 : skin, 0, -0.15 * k));
    const elbow = pivot(0, -0.3 * k, 0);
    elbow.add(capsule(limbW * 0.55, 0.22 * k, o.skeletal ? 0xe8e4d8 : skin, 0, -0.14 * k));
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.055 * k * (o.skeletal ? 0.8 : 1.1), 8, 6), mat(skin));
    hand.position.set(0, -0.3 * k, 0.01);
    hand.castShadow = true;
    elbow.add(hand);
    shoulder.add(elbow);
    body.add(shoulder);
    return { shoulder, elbow };
  };
  const left = makeArm(-1);
  const right = makeArm(1);

  // оружие в правой руке
  if (o.weapon && o.weapon !== 'none') {
    const hand = right.elbow;
    if (o.weapon === 'club') {
      const club = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 0.85, 7), mat(0x5c4033));
      club.position.set(0, -0.6, 0.06); club.rotation.x = 0.3;
      hand.add(club);
    } else if (o.weapon === 'axe') {
      hand.add(part(0.05, 0.8, 0.05, 0x4a3520, -0.5, 0.05));
      const blade = part(0.04, 0.3, 0.3, 0xb0b0b8, -0.78, 0.16);
      blade.rotation.y = 0.2;
      hand.add(blade);
    } else if (o.weapon === 'sword') {
      hand.add(part(0.06, 0.02, 0.06, 0x7a5a3a, -0.32, 0.02));
      hand.add(part(0.05, 0.7, 0.02, 0xc8c8d0, -0.68, 0.02));
    } else if (o.weapon === 'bow') {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.03, 6, 14, Math.PI), mat(0x5c4033));
      bow.position.set(0, -0.35, 0.1);
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
      hand.add(bow);
    } else if (o.weapon === 'staff') {
      hand.add(part(0.04, 1.4, 0.04, 0x5c4033, -0.5, 0.05));
      const gem = spherePart(0.08, 0x8a2be2, 0, 0.22, 0.05);
      hand.add(gem);
    }
  }

  // хвост вместо ног (змеелюди)
  const tail: THREE.Group[] = [];
  if (o.tailSegments) {
    let parent = body;
    for (let i = 0; i < o.tailSegments; i++) {
      const seg = pivot(0, i === 0 ? 0.92 * k : 0, 0);
      const r = 0.2 * k * (1 - i / (o.tailSegments + 3));
      const mesh = spherePart(r, cloth, 0, 0, 0);
      mesh.scale.set(1, 0.9, 1.45);
      seg.add(mesh);
      if (i > 0) {
        seg.position.y = -0.155 * k;
        seg.position.z = -0.16 * k;
      } else {
        seg.position.z = -0.05 * k;
      }
      parent.add(seg);
      parent = seg;
      tail.push(seg);
    }
  } else {
    // ноги: бедро → колено → стопа
    const makeLeg = (side: 1 | -1) => {
      const hip = pivot(side * 0.13 * bulk, 0.92 * k, 0);
      hip.add(capsule(0.075 * k * (o.skeletal ? 0.7 : 1), 0.26 * k, o.skeletal ? 0xe8e4d8 : cloth, 0, -0.2 * k));
      const knee = pivot(0, -0.4 * k, 0);
      knee.add(capsule(0.062 * k * (o.skeletal ? 0.7 : 1), 0.24 * k, o.skeletal ? 0xe8e4d8 : cloth, 0, -0.19 * k));
      knee.add(part(0.15 * k, 0.075 * k, 0.26 * k, 0x2a2a2a, -0.4 * k, 0.06));
      hip.add(knee);
      body.add(hip);
      return { hip, knee };
    };
    const legL = makeLeg(-1);
    const legR = makeLeg(1);
    const rig: Rig = {
      body,
      hipL: legL.hip, hipR: legR.hip, kneeL: legL.knee, kneeR: legR.knee,
      armL: left.shoulder, armR: right.shoulder, elbowL: left.elbow, elbowR: right.elbow,
      head: headPivot,
      tail: tail.length ? tail : undefined,
    };
    root.userData.rig = rig;
    return root;
  }

  // мантия (плавающие/жрецы)
  if (o.robe) {
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.42 * bulk, 1.15 * k, 10, 1, true), mat(cloth));
    robe.position.y = 0.62 * k;
    robe.castShadow = true;
    body.add(robe);
  }

  const rig: Rig = {
    body,
    armL: left.shoulder, armR: right.shoulder, elbowL: left.elbow, elbowR: right.elbow,
    head: headPivot,
    tail: tail.length ? tail : undefined,
  };
  root.userData.rig = rig;
  return root;
}

/** Кентавр: конский корпус на четырёх ногах + торс всадника. */
function centaur(cloth: number, skin: number, armored: boolean): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const hide = 0x6b4a2a;
  const metal = 0x9a9aa4;

  // корпус коня: вытянутое тело, круп и грудь (сглаженные, не коробки)
  const barrel = taper(0.3, 0.27, 1.2, hide, 0, 1.0, 0, 10);
  barrel.rotation.x = Math.PI / 2;
  body.add(barrel);
  const rump = spherePart(0.33, hide, 0, 1.0, -0.6); rump.scale.set(1, 1, 1.1); body.add(rump);
  const horseChest = spherePart(0.28, hide, 0, 1.0, 0.56); horseChest.scale.set(1, 1, 1.05); body.add(horseChest);

  // хвост
  const tailPivot = pivot(0, 1.2, -1.0);
  for (let i = 0; i < 3; i++) {
    const seg = spherePart(0.085 - i * 0.018, 0x3a2a18, 0, -0.1 - i * 0.13, -0.1 - i * 0.09);
    seg.scale.set(1, 1.5, 1);
    tailPivot.add(seg);
  }
  body.add(tailPivot);

  // торс всадника
  body.add(taper(0.26, 0.2, 0.62, cloth, 0, 1.5, 0.42, 8));
  body.add(taper(0.21, 0.22, 0.07, 0x2a2620, 0, 1.24, 0.42));
  if (armored) {
    body.add(taper(0.23, 0.2, 0.26, metal, 0, 1.68, 0.44));
    for (const side of [-1, 1]) {
      const pad = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 7, 0, Math.PI * 2, 0, Math.PI / 1.7), mat(metal));
      pad.position.set(side * 0.2, 1.78, 0.42);
      pad.scale.set(1.05, 0.75, 1.05);
      pad.castShadow = true;
      body.add(pad);
    }
  }

  // голова
  const headPivot = pivot(0, 1.88, 0.46);
  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.135, 1), mat(skin));
  skull.position.set(0, 0.11, 0.02);
  skull.scale.set(0.95, 1.05, 1.05);
  skull.castShadow = true;
  headPivot.add(skull);
  headPivot.add(capsule(0.05, 0.1, skin, 0, -0.05, 0.01));
  headPivot.add(part(0.11, 0.05, 0.11, skin, 0.055, 0.02));
  headPivot.add(eye(-0.055, 0.12, 0.115, 0xff5522));
  headPivot.add(eye(0.055, 0.12, 0.115, 0xff5522));
  body.add(headPivot);

  // руки всадника
  const arms = (side: 1 | -1) => {
    const shoulder = pivot(side * 0.24, 1.72, 0.42);
    const upper = capsule(0.055, 0.18, skin, 0, -0.12);
    shoulder.add(upper);
    const elbow = pivot(0, -0.26, 0);
    elbow.add(capsule(0.048, 0.16, skin, 0, -0.11));
    const hand = spherePart(0.055, skin, 0, -0.23, 0.01);
    elbow.add(hand);
    if (armored) {
      // короткий меч в правой руке
      if (side === 1) {
        const guard = part(0.07, 0.02, 0.07, 0x7a5a3a, 0, -0.28, 0.01);
        const blade = part(0.045, 0.4, 0.02, 0xc8c8d0, 0, -0.49, 0.01);
        elbow.add(guard, blade);
      } else {
        const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.03, 10), mat(0x6b4a2f));
        shield.rotation.set(Math.PI / 2, 0, 0);
        shield.position.set(side * 0.06, -0.2, 0.08);
        elbow.add(shield);
      }
    } else {
      // лук
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.022, 6, 14, Math.PI), mat(0x5c4033));
      bow.position.set(0, -0.24, 0.1);
      bow.rotation.set(0, Math.PI / 2, Math.PI / 2);
      elbow.add(bow);
    }
    shoulder.add(elbow);
    body.add(shoulder);
    return { shoulder, elbow };
  };
  const left = arms(-1);
  const right = arms(1);

  // четыре ноги: бедро → колено → копыто
  const legs = (x: number, z: number) => {
    const hip = pivot(x, 0.92, z);
    hip.add(capsule(0.078, 0.26, hide, 0, -0.18));
    const knee = pivot(0, -0.42, 0);
    knee.add(capsule(0.062, 0.26, 0x5a3f24, 0, -0.17));
    knee.add(part(0.15, 0.09, 0.19, 0x2a2a2a, -0.44, 0.04));
    hip.add(knee);
    body.add(hip);
    return { hip, knee };
  };
  const frontL = legs(-0.2, 0.56);
  const frontR = legs(0.2, 0.56);
  const backL = legs(-0.2, -0.52);
  const backR = legs(0.2, -0.52);

  root.userData.rig = {
    body, hipL: frontL.hip, hipR: frontR.hip, kneeL: frontL.knee, kneeR: frontR.knee,
    hipBL: backL.hip, hipBR: backR.hip, kneeBL: backL.knee, kneeBR: backR.knee,
    armL: left.shoulder, armR: right.shoulder, elbowL: left.elbow, elbowR: right.elbow,
    head: headPivot, tail: [tailPivot],
  } as Rig;
  return root;
}

export function buildEnemyMesh(id: string, color: number, scale = 1): THREE.Group {
  let g: THREE.Group;
  switch (id) {
    case 'Stalker':
      g = humanoid({ skin: 0x4a6b33, cloth: color, height: 1.85, bulk: 0.85, hunch: 0.28, horns: true, eyeColor: 0xffe066 });
      break;
    case 'Ettin':
      g = humanoid({ skin: 0xd9a066, cloth: color, height: 2.5, bulk: 1.6, hunch: 0.12, heads: 2, horns: true, headScale: 1.25, cape: 0x4a3a22, weapon: 'club' });
      break;
    case 'Ophidian':
      g = humanoid({ skin: 0x2f7a4a, cloth: color, height: 1.6, bulk: 0.9, hunch: 0.2, tailSegments: 6, eyeColor: 0xffd700 });
      break;
    case 'ChaosSerpent':
      g = humanoid({ skin: 0x8a2b2b, cloth: color, height: 1.9, bulk: 1.1, hunch: 0.1, tailSegments: 8, eyeColor: 0xff2200 });
      break;
    case 'CentaurArcher':
    case 'CentaurSwordsman':
      g = centaur(color, 0xd9a066, id === 'CentaurSwordsman');
      break;
    case 'Slaughtaur':
      g = humanoid({ skin: 0x7a5a3a, cloth: color, height: 2.3, bulk: 1.5, hunch: 0.2, horns: true, headScale: 1.15, weapon: 'axe' });
      break;
    case 'Golem':
      g = humanoid({ skin: color, cloth: color, armor: 0x6a6a70, height: 2.4, bulk: 1.9, weapon: 'none', eyeColor: 0x66ccff });
      break;
    case 'Revenant':
      g = humanoid({ skin: 0xe8e4d8, cloth: 0x3a3a44, height: 1.9, bulk: 0.9, skeletal: true, weapon: 'sword', eyeColor: 0xff3300 });
      break;
    case 'Banshee':
      g = humanoid({ skin: 0xdfe8f5, cloth: color, height: 1.9, bulk: 0.8, robe: true, tailSegments: 3, eyeColor: 0x88ccff });
      break;
    case 'Afrit':
      g = humanoid({ skin: 0xff8c00, cloth: color, height: 2.0, bulk: 1.1, robe: true, tailSegments: 3, horns: true, eyeColor: 0xffff66 });
      break;
    case 'DarkBishop':
      g = humanoid({ skin: 0x1a1a2e, cloth: color, height: 2.1, bulk: 1.0, robe: true, tailSegments: 3, weapon: 'staff', eyeColor: 0xcc66ff });
      break;
    case 'Wendigo':
      g = humanoid({ skin: 0xcfe4f0, cloth: color, height: 2.1, bulk: 1.0, hunch: 0.3, horns: true, eyeColor: 0x99e6ff });
      break;
    case 'Reiver':
      g = humanoid({ skin: 0xd9a066, cloth: color, height: 1.85, bulk: 1.0, weapon: 'sword', eyeColor: 0xffaa00 });
      break;
    default:
      g = humanoid({ skin: 0xd9a066, cloth: color, height: 1.8, bulk: 1.0, weapon: 'sword' });
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildBossMesh(id: string): THREE.Group {
  let g: THREE.Group;
  switch (id) {
    case 'Maulotaur':
      g = humanoid({ skin: 0x7a4a26, cloth: 0x5c3317, armor: 0x8a5a2a, height: 3.0, bulk: 1.7, hunch: 0.15, horns: true, headScale: 1.2, cape: 0x6b2016, weapon: 'axe', eyeColor: 0xff4400 });
      g.scale.setScalar(1.3);
      break;
    case 'DeathWyvern': {
      g = new THREE.Group();
      const body = new THREE.Group();
      g.add(body);
      // туловище — вытянутое тело, а не коробка
      const belly = spherePart(0.56, 0x2e4a2e, 0, 1.15, -0.15);
      belly.scale.set(0.78, 0.72, 1.55);
      body.add(belly);
      const chest = spherePart(0.42, 0x365636, 0, 1.02, 0.55);
      chest.scale.set(0.95, 0.9, 0.9);
      body.add(chest);
      // гребень вдоль хребта
      for (let i = 0; i < 4; i++) {
        const spike = cone(0.07, 0.22, 0x22361f, 0, 1.6 - i * 0.02, 0.1 - i * 0.36);
        spike.rotation.x = -0.25;
        body.add(spike);
      }
      // шея и голова
      const neck = pivot(0, 1.35, 0.62);
      const neckLow = spherePart(0.24, 0x2e4a2e, 0, 0.1, 0.2); neckLow.scale.set(0.85, 0.85, 1.35);
      const neckHigh = spherePart(0.2, 0x365636, 0, 0.22, 0.52); neckHigh.scale.set(0.85, 0.85, 1.2);
      const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 1), mat(0x365636));
      skull.position.set(0, 0.26, 0.82); skull.scale.set(0.9, 0.85, 1.3); skull.castShadow = true;
      neck.add(neckLow, neckHigh, skull);
      neck.add(part(0.22, 0.09, 0.3, 0x2e4a2e, 0.19, 0.92));   // челюсть
      neck.add(eye(-0.1, 0.32, 0.98, 0xff3300, 0.045));
      neck.add(eye(0.1, 0.32, 0.98, 0xff3300, 0.045));
      for (const side of [-1, 1]) {
        const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.28, 6), mat(0x1d1d1d));
        horn.position.set(side * 0.11, 0.42, 0.78);
        horn.rotation.set(-1.1, 0, side * 0.25);
        neck.add(horn);
      }
      body.add(neck);
      const wingL = pivot(-0.35, 1.5, 0);
      const wingMeshL = part(1.8, 0.06, 0.9, 0x4a6b4a, 0, 0.2);
      wingMeshL.rotation.z = 0.15;
      wingL.add(wingMeshL);
      const wingR = pivot(0.35, 1.5, 0);
      const wingMeshR = part(1.8, 0.06, 0.9, 0x4a6b4a, 0, 0.2);
      wingMeshR.rotation.z = -0.15;
      wingR.add(wingMeshR);
      body.add(wingL, wingR);
      const legs = pivot(0, 0.9, 0.2);
      legs.add(part(0.2, 0.6, 0.2, 0x2e4a2e, -0.3, 0.2));
      legs.add(part(0.2, 0.6, 0.2, 0x2e4a2e, -0.3, -0.3));
      body.add(legs);
      const tail: THREE.Group[] = [];
      let parent = pivot(0, 1.2, -0.8);
      body.add(parent);
      for (let i = 0; i < 4; i++) {
        const seg = pivot(0, 0, -0.35);
        seg.add(spherePart(0.22 - i * 0.03, 0x2e4a2e, 0, 0, -0.15));
        parent.add(seg);
        parent = seg;
        tail.push(seg);
      }
      g.userData.rig = { body, head: neck, wings: [wingL, wingR], tail } as Rig;
      g.scale.setScalar(1.5);
      break;
    }
    case 'IronLich':
      g = humanoid({ skin: 0xe8e4d8, cloth: 0x3a3a44, armor: 0x555560, height: 2.6, bulk: 1.2, skeletal: true, weapon: 'staff', eyeColor: 0x00ffff });
      g.scale.setScalar(1.3);
      break;
    case 'Heresiarch':
      g = humanoid({ skin: 0x2a1a3e, cloth: 0x1a1a3e, height: 2.9, bulk: 1.4, robe: true, tailSegments: 4, weapon: 'staff', eyeColor: 0xff2200 });
      g.scale.setScalar(1.35);
      break;
    case 'Korax':
      g = humanoid({ skin: 0x7d5d66, cloth: 0x35303b, armor: 0x6d6a78, height: 2.9, bulk: 1.55, hunch: 0.1, horns: true, headScale: 1.25, cape: 0x5e1b1b, weapon: 'axe', eyeColor: 0xff4a14 });
      g.scale.setScalar(1.4);
      break;
    default:
      g = humanoid({ skin: 0xd9a066, cloth: 0x4b0082, height: 2.2, bulk: 1.0, robe: true, tailSegments: 3, weapon: 'staff', eyeColor: 0xffd700 });
      g.scale.setScalar(1.5);
  }
  return g;
}

export function buildWeaponViewModel(id: string, stage: number): THREE.Group {
  const g = new THREE.Group();
  const wood = 0x6b4a2a;
  const steel = 0xa8a8b4;
  const skin = stage >= 3 ? 0xbfa27a : 0xd9a066;

  // рука героя: округлое предплечье в манжете, кулак со «сбитыми» костяшками
  const hand = new THREE.Group();
  const forearm = capsule(0.048, 0.24, skin, 0, 0, 0.15);
  forearm.rotation.x = Math.PI / 2;
  const cuff = cyl(0.062, 0.055, 0.1, 0x3f4a35, 0, 0, 0.31, 10);
  cuff.rotation.x = Math.PI / 2;
  const wrist = capsule(0.05, 0.04, skin, 0, 0, 0.03);
  wrist.rotation.x = Math.PI / 2;
  const fist = spherePart(0.063, skin, 0, -0.005, -0.03);
  fist.scale.set(1.02, 0.94, 1.12);
  const knuckle = part(0.1, 0.045, 0.05, skin, 0, 0.012, -0.085);
  const thumb = capsule(0.019, 0.05, skin, 0.045, 0.03, -0.015);
  thumb.rotation.set(Math.PI / 2.4, 0, 0.5);
  hand.add(forearm, cuff, wrist, fist, knuckle, thumb);

  if (id === 'slingshot') {
    const frame = new THREE.Group();
    frame.add(part(0.05, 0.26, 0.05, wood, 0, -0.02, -0.1));
    frame.add(part(0.2, 0.045, 0.045, wood, 0, 0.1, -0.1));
    frame.add(part(0.045, 0.12, 0.045, wood, -0.09, 0.15, -0.1));
    frame.add(part(0.045, 0.12, 0.045, wood, 0.09, 0.15, -0.1));
    frame.add(part(0.16, 0.012, 0.012, 0x2a2a2a, 0, 0.14, -0.05));  // резинка
    frame.add(spherePart(0.035, 0x777777, 0, 0.14, 0.0));            // камень
    g.add(frame);
  } else if (id === 'crossbow') {
    const bow = new THREE.Group();
    bow.add(part(0.07, 0.07, 0.62, wood, 0, 0, -0.18));                // ложе
    bow.add(part(0.02, 0.05, 0.5, 0x6b4a2a, 0, -0.05, -0.22));
    const limb = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.035, 0.05), mat(steel));
    limb.position.set(0, 0.02, -0.42);
    limb.rotation.z = 0.08;
    const limb2 = limb.clone();
    limb2.rotation.z = -0.08;
    bow.add(limb, limb2);
    bow.add(part(0.26, 0.008, 0.008, 0xd8d8d8, 0, 0.04, -0.56));       // тетива
    bow.add(part(0.012, 0.012, 0.26, 0x8b5a2b, 0, 0.03, -0.4));        // болт
    bow.add(part(0.03, 0.06, 0.03, 0x333333, 0, -0.06, -0.02));        // спуск
    g.add(bow);
  } else if (id === 'staff') {
    const staff = new THREE.Group();
    staff.add(cyl(0.028, 0.032, 0.95, wood, 0, 0.12, -0.12, 8));
    for (let i = 0; i < 4; i++) staff.add(cyl(0.036, 0.036, 0.05, 0x8b6a3a, 0, -0.3 + i * 0.09, -0.12, 8)); // обмотка
    const gemColor = stage >= 3 ? 0x9400d3 : 0xffe066;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), new THREE.MeshStandardMaterial({
      color: gemColor, emissive: gemColor, emissiveIntensity: 1.2, roughness: 0.2,
    }));
    gem.position.set(0, 0.62, -0.12);
    const claw = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.012, 5, 10), mat(0x9a9aa4));
    claw.position.set(0, 0.6, -0.12);
    claw.rotation.x = Math.PI / 2;
    staff.add(gem, claw);
    const light = new THREE.PointLight(gemColor, 0.7, 3);
    light.position.set(0, 0.62, -0.12);
    staff.add(light);
    g.add(staff);
  } else if (id === 'fists') {
    // вторая рука — герой бьёт поочерёдно
    const other = capsule(0.048, 0.24, skin, -0.32, -0.08, 0.15);
    other.rotation.x = Math.PI / 2;
    const otherCuff = cyl(0.062, 0.055, 0.1, 0x3f4a35, -0.32, -0.08, 0.31, 10);
    otherCuff.rotation.x = Math.PI / 2;
    const otherFist = spherePart(0.062, skin, -0.32, -0.085, -0.03);
    otherFist.scale.set(1.02, 0.94, 1.12);
    g.add(other, otherCuff, otherFist);
  } else if (id === 'firebook') {
    const book = new THREE.Group();
    book.add(part(0.3, 0.04, 0.24, 0x6b1010, 0, 0.02, -0.16));
    book.add(part(0.14, 0.02, 0.22, 0xffe9b0, -0.07, 0.05, -0.16));
    book.add(part(0.14, 0.02, 0.22, 0xf5deb3, 0.07, 0.05, -0.16));
    const glow = new THREE.PointLight(0xffa500, 0.6, 3);
    glow.position.set(0, 0.12, -0.16);
    book.add(glow);
    g.add(book);
  } else if (id === 'acidwand') {
    const wand = new THREE.Group();
    wand.add(cyl(0.025, 0.03, 0.55, 0x2e8b57, 0, 0.1, -0.12, 8));
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({
      color: 0x7fff00, emissive: 0x7fff00, emissiveIntensity: 1.1, roughness: 0.3,
    }));
    orb.position.set(0, 0.4, -0.12);
    wand.add(orb);
    g.add(wand);
  } else if (id === 'icesphere' || id === 'artifact') {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), new THREE.MeshStandardMaterial({
      color: id === 'icesphere' ? 0x9fd8ff : 0xb266ff,
      emissive: id === 'icesphere' ? 0x2a6fa8 : 0x6a1fa8,
      emissiveIntensity: 1.0,
      roughness: 0.15,
      transparent: true,
      opacity: 0.9,
    }));
    orb.position.set(0, 0.05, -0.12);
    const halo = new THREE.PointLight(id === 'icesphere' ? 0x66ccff : 0xaa66ff, 0.7, 3);
    halo.position.copy(orb.position);
    g.add(orb, halo);
  }

  g.add(hand);
  g.position.set(0.35, -0.3, -0.6);
  return g;
}

export function buildLeverMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.4, 0.8, 0.4, 0x696969, 0, 0.4, 0));
  const handle = box(0.08, 0.6, 0.08, 0x8b0000, 0, 0.9, 0);
  handle.rotation.x = -0.4;
  g.add(handle);
  g.add(sph(0.08, 0xff0000, 0, 1.15, -0.12));
  return g;
}

export function buildPortalMesh(state: string): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.6, 3.2, 0.6, 0x696969, -1.4, 1.6, 0));
  g.add(box(0.6, 3.2, 0.6, 0x696969, 1.4, 1.6, 0));
  g.add(box(3.4, 0.6, 0.6, 0x696969, 0, 3.4, 0));
  const col = state === 'open' ? 0x00ffff : state === 'lit' ? 0xffa500 : 0x333333;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(2.2, 3.0),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: state === 'dormant' ? 0.15 : 0.7, side: THREE.DoubleSide })
  );
  plane.position.set(0, 1.7, 0);
  g.add(plane);
  const light = new THREE.PointLight(col, state === 'dormant' ? 0 : 2, 10);
  light.position.set(0, 2, 0.5);
  g.add(light);
  return g;
}

export function buildCrystalMesh(type: string): THREE.Group {
  const g = new THREE.Group();
  const colors: Record<string, number> = { fire: 0xff4500, ice: 0x00bfff, lightning: 0xffe600, acid: 0x7fff00, dark: 0x9400d3 };
  const c = colors[type] || 0xffffff;
  g.add(box(0.4, 0.6, 0.4, 0x696969, 0, 0.3, 0));
  const cry = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.6, roughness: 0.2 }));
  cry.position.y = 1.0;
  g.add(cry);
  return g;
}

export function buildTotemMesh(): THREE.Group {
  const g = new THREE.Group();
  g.add(cyl(0.3, 0.4, 2.2, 0x5c4033, 0, 1.1, 0));
  g.add(box(0.6, 0.4, 0.6, 0x8b0000, 0, 2.4, 0));
  g.add(sph(0.2, 0xffd700, 0, 2.8, 0));
  return g;
}

export function buildPickupMesh(kind: string): THREE.Group {
  const g = new THREE.Group();
  if (kind === 'page') {
    const sheet = mat(0xf5deb3, { emissive: 0xffe9a8, emissiveIntensity: 0.7, roughness: 0.7 });
    const cover = mat(0x8b0000, { roughness: 0.6 });
    const paper = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.04, 0.95), sheet);
    paper.position.y = 1.1;
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.06, 0.99), cover);
    back.position.y = 1.07;
    const glow = new THREE.PointLight(0xffd27f, 1.1, 7);
    glow.position.y = 1.2;
    g.add(paper, back, glow);
  } else if (kind === 'potion') {
    g.add(cyl(0.12, 0.15, 0.3, 0x00ff00, 0, 0.5, 0));
    g.add(cyl(0.05, 0.05, 0.15, 0xcccccc, 0, 0.72, 0));
  } else if (kind === 'health') {
    g.add(sph(0.2, 0xff0000, 0, 0.6, 0));
  } else if (kind === 'mana') {
    g.add(sph(0.2, 0x0000ff, 0, 0.6, 0));
  } else if (kind === 'find') {
    g.add(box(0.35, 0.35, 0.35, 0xffd700, 0, 0.6, 0));
  }
  return g;
}
