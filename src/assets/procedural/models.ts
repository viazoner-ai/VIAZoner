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

export function buildEnemyMesh(id: string, color: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const c = color;
  switch (id) {
    case 'Stalker': {
      g.add(box(1.4, 0.5, 0.6, c, 0, 0.5, 0));
      g.add(box(0.5, 0.4, 0.5, 0x3a5c22, 0.9, 0.55, 0));
      g.add(box(0.9, 0.15, 0.15, c, -1.0, 0.55, 0));
      g.add(box(0.15, 0.4, 0.15, c, 0.5, 0.2, 0.25));
      g.add(box(0.15, 0.4, 0.15, c, 0.5, 0.2, -0.25));
      g.add(box(0.15, 0.4, 0.15, c, -0.5, 0.2, 0.25));
      g.add(box(0.15, 0.4, 0.15, c, -0.5, 0.2, -0.25));
      break;
    }
    case 'Ettin': {
      g.add(box(1.0, 1.4, 0.7, c, 0, 1.0, 0));
      g.add(sph(0.28, 0xd9a066, 0.25, 1.9, 0.2));
      g.add(sph(0.28, 0xd9a066, -0.25, 1.9, 0.2));
      g.add(box(0.25, 1.1, 0.25, c, 0.65, 1.0, 0));
      g.add(box(0.25, 1.1, 0.25, c, -0.65, 1.0, 0));
      g.add(box(0.3, 0.6, 0.3, 0x5c4033, 0.9, 1.2, 0.3));
      break;
    }
    case 'CentaurArcher':
    case 'CentaurSwordsman': {
      g.add(box(1.6, 0.6, 0.6, 0x8b5a2b, 0, 0.7, 0));
      g.add(box(0.5, 0.7, 0.5, c, 0.8, 1.3, 0));
      g.add(sph(0.22, 0xd9a066, 0.8, 1.85, 0));
      g.add(box(0.12, 0.5, 0.12, 0x8b5a2b, 1.2, 0.25, 0.2));
      g.add(box(0.12, 0.5, 0.12, 0x8b5a2b, 1.2, 0.25, -0.2));
      g.add(box(0.12, 0.5, 0.12, 0x8b5a2b, -0.6, 0.25, 0.2));
      g.add(box(0.12, 0.5, 0.12, 0x8b5a2b, -0.6, 0.25, -0.2));
      if (id === 'CentaurArcher') {
        const bow = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.04, 6, 14, Math.PI), mat(0x5c4033));
        bow.position.set(1.0, 1.3, 0.5); bow.rotation.y = Math.PI / 2;
        g.add(bow);
      } else {
        g.add(box(0.08, 0.7, 0.08, 0xc0c0c0, 1.0, 1.3, 0.5));
      }
      break;
    }
    case 'Ophidian': {
      for (let i = 0; i < 5; i++) g.add(sph(0.32 - i * 0.03, c, -i * 0.35, 0.4 + Math.sin(i) * 0.1, 0));
      g.add(sph(0.3, 0x1a5c2e, 0.4, 0.7, 0));
      break;
    }
    case 'Slaughtaur': {
      g.add(box(1.5, 0.7, 0.7, c, 0, 0.8, 0));
      g.add(box(0.5, 0.5, 0.5, 0x4a4a4a, 0.9, 0.9, 0));
      g.add(box(0.1, 0.4, 0.1, 0xffffff, 0.9, 1.3, 0.2));
      g.add(box(0.1, 0.4, 0.1, 0xffffff, 0.9, 1.3, -0.2));
      g.add(box(0.5, 0.2, 0.2, 0x333333, 1.1, 0.8, 0.4));
      break;
    }
    case 'Golem': {
      g.add(box(1.2, 1.5, 0.8, c, 0, 1.1, 0));
      g.add(box(0.5, 0.5, 0.5, 0x555555, 0, 2.1, 0));
      g.add(box(0.35, 1.3, 0.35, c, 0.8, 1.1, 0));
      g.add(box(0.35, 1.3, 0.35, c, -0.8, 1.1, 0));
      g.add(box(0.4, 0.8, 0.4, c, 0.3, 0.4, 0));
      g.add(box(0.4, 0.8, 0.4, c, -0.3, 0.4, 0));
      break;
    }
    case 'Revenant': {
      g.add(box(0.7, 1.2, 0.4, 0xe8e8e8, 0, 1.0, 0));
      g.add(sph(0.25, 0xe8e8e8, 0, 1.85, 0));
      g.add(box(0.18, 0.9, 0.18, 0xe8e8e8, 0.45, 1.0, 0));
      g.add(box(0.18, 0.9, 0.18, 0xe8e8e8, -0.45, 1.0, 0));
      g.add(box(0.06, 0.8, 0.06, 0x8b0000, 0.6, 1.2, 0.3));
      break;
    }
    case 'Banshee': {
      g.add(cone(0.5, 1.4, c, 0, 1.2, 0));
      g.add(sph(0.3, 0xf5f5f5, 0, 2.0, 0));
      g.add(cone(0.35, 0.6, 0x6a5acd, 0, 0.3, 0));
      break;
    }
    case 'Afrit': {
      g.add(cone(0.55, 1.5, c, 0, 1.1, 0));
      g.add(sph(0.32, 0xffd700, 0, 2.0, 0));
      g.add(cone(0.2, 0.5, 0xff8c00, 0.4, 1.8, 0));
      g.add(cone(0.2, 0.5, 0xff8c00, -0.4, 1.8, 0));
      break;
    }
    case 'DarkBishop': {
      g.add(cone(0.6, 1.6, c, 0, 1.1, 0));
      g.add(sph(0.3, 0x1a1a2e, 0, 2.0, 0));
      g.add(box(0.4, 0.3, 0.4, 0x9400d3, 0, 2.35, 0));
      break;
    }
    case 'Wendigo': {
      g.add(box(1.3, 0.6, 0.5, c, 0, 0.8, 0));
      g.add(box(0.4, 0.4, 0.4, 0xe0f0ff, 0.8, 1.1, 0));
      g.add(box(0.08, 0.5, 0.08, 0xffffff, 0.8, 1.5, 0.15));
      g.add(box(0.08, 0.5, 0.08, 0xffffff, 0.8, 1.5, -0.15));
      g.add(box(0.12, 0.5, 0.12, c, 0.5, 0.25, 0.2));
      g.add(box(0.12, 0.5, 0.12, c, 0.5, 0.25, -0.2));
      g.add(box(0.12, 0.5, 0.12, c, -0.5, 0.25, 0.2));
      g.add(box(0.12, 0.5, 0.12, c, -0.5, 0.25, -0.2));
      break;
    }
    case 'ChaosSerpent': {
      for (let i = 0; i < 6; i++) g.add(sph(0.35 - i * 0.02, c, -i * 0.3, 0.5, Math.sin(i * 0.8) * 0.3));
      g.add(sph(0.35, 0xff0000, 0.5, 1.0, 0.2));
      g.add(sph(0.35, 0xff0000, 0.5, 1.0, -0.2));
      break;
    }
    case 'Reiver': {
      g.add(box(0.8, 1.2, 0.5, c, 0, 1.0, 0));
      g.add(sph(0.26, 0xd9a066, 0, 1.85, 0));
      g.add(box(0.2, 0.9, 0.2, c, 0.5, 1.0, 0));
      g.add(box(0.2, 0.9, 0.2, c, -0.5, 1.0, 0));
      g.add(box(0.5, 0.15, 0.15, 0xc0c0c0, 0.6, 1.2, 0.2));
      break;
    }
    default: {
      g.add(box(0.8, 1.2, 0.6, c, 0, 1.0, 0));
      g.add(sph(0.28, 0xd9a066, 0, 1.85, 0));
    }
  }
  g.scale.setScalar(scale);
  return g;
}

export function buildBossMesh(id: string): THREE.Group {
  const g = new THREE.Group();
  if (id === 'Maulotaur') {
    g.add(box(2.2, 1.2, 1.2, 0x5c3317, 0, 1.0, 0));
    g.add(box(0.8, 0.8, 0.8, 0x3d220f, 1.4, 1.3, 0));
    g.add(box(0.15, 0.6, 0.15, 0xffffff, 1.4, 1.9, 0.3));
    g.add(box(0.15, 0.6, 0.15, 0xffffff, 1.4, 1.9, -0.3));
    g.add(box(0.3, 0.8, 0.3, 0x5c3317, 0.8, 0.4, 0.4));
    g.add(box(0.3, 0.8, 0.3, 0x5c3317, 0.8, 0.4, -0.4));
    g.add(box(0.3, 0.8, 0.3, 0x5c3317, -0.8, 0.4, 0.4));
    g.add(box(0.3, 0.8, 0.3, 0x5c3317, -0.8, 0.4, -0.4));
    g.scale.setScalar(1.4);
  } else if (id === 'DeathWyvern') {
    g.add(box(1.6, 0.8, 0.8, 0x2e4a2e, 0, 1.2, 0));
    g.add(cone(0.4, 1.0, 0x2e4a2e, 1.0, 1.4, 0));
    const w1 = box(2.2, 0.08, 0.9, 0x4a6b4a, 0, 1.6, 0.9);
    const w2 = box(2.2, 0.08, 0.9, 0x4a6b4a, 0, 1.6, -0.9);
    g.add(w1); g.add(w2);
    g.add(box(0.8, 0.2, 0.2, 0x2e4a2e, -1.0, 1.2, 0));
    g.scale.setScalar(1.6);
  } else if (id === 'IronLich') {
    g.add(box(1.0, 1.6, 0.6, 0x3a3a3a, 0, 1.2, 0));
    g.add(sph(0.35, 0x00ffff, 0, 2.2, 0));
    g.add(box(0.5, 0.5, 0.5, 0x555555, 0, 2.6, 0));
    g.add(box(0.2, 1.0, 0.2, 0x888888, 0.6, 1.2, 0));
    g.add(box(0.8, 0.1, 0.8, 0x222222, 0, 0.3, 0));
    g.scale.setScalar(1.5);
  } else if (id === 'Heresiarch') {
    g.add(cone(0.9, 2.2, 0x1a1a3e, 0, 1.4, 0));
    g.add(sph(0.4, 0xff0000, 0, 2.6, 0));
    g.add(box(0.6, 0.6, 0.6, 0x9400d3, 0, 3.1, 0));
    g.scale.setScalar(1.6);
  } else if (id === 'Korax') {
    g.add(box(1.8, 2.0, 1.0, 0x1a1a1a, 0, 1.4, 0));
    g.add(sph(0.5, 0xff0000, 0, 2.7, 0));
    g.add(box(0.4, 1.4, 0.4, 0x333333, 1.1, 1.4, 0));
    g.add(box(0.4, 1.4, 0.4, 0x333333, -1.1, 1.4, 0));
    g.add(box(2.4, 0.2, 1.2, 0x9400d3, 0, 0.4, 0));
    g.scale.setScalar(1.8);
  } else {
    // Triad mage
    g.add(cone(0.7, 1.8, 0x4b0082, 0, 1.2, 0));
    g.add(sph(0.32, 0xd9a066, 0, 2.2, 0));
    g.add(box(0.5, 0.5, 0.5, 0xffd700, 0, 2.7, 0));
  }
  return g;
}

export function buildWeaponViewModel(id: string, stage: number): THREE.Group {
  const g = new THREE.Group();
  const c = 0x5c4033;
  if (id === 'slingshot') {
    g.add(box(0.08, 0.25, 0.08, c, 0, 0, 0));
    g.add(box(0.2, 0.08, 0.06, c, 0, 0.15, 0));
    g.add(box(0.06, 0.12, 0.06, c, -0.08, 0.2, 0));
    g.add(box(0.06, 0.12, 0.06, c, 0.08, 0.2, 0));
  } else if (id === 'crossbow') {
    g.add(box(0.06, 0.06, 0.6, c, 0, 0, 0));
    g.add(box(0.4, 0.04, 0.06, 0x888888, 0, 0, 0.25));
    g.add(box(0.05, 0.15, 0.05, 0x333333, 0, -0.08, -0.1));
  } else if (id === 'staff') {
    g.add(cyl(0.03, 0.03, 0.7, c, 0, 0, 0));
    g.add(sph(0.07, stage >= 3 ? 0x9400d3 : 0xffe600, 0, 0.38, 0));
  } else if (id === 'fists') {
    g.add(box(0.12, 0.12, 0.12, stage >= 2 ? 0x8b5a2b : 0xd9a066, 0, 0, 0));
  } else if (id === 'firebook') {
    g.add(box(0.25, 0.05, 0.35, 0x8b0000, 0, 0, 0));
    g.add(box(0.23, 0.06, 0.33, 0xffd700, 0, 0.01, 0));
  } else if (id === 'acidwand') {
    g.add(cyl(0.03, 0.04, 0.5, 0x2e8b57, 0, 0, 0));
    g.add(sph(0.06, 0x7fff00, 0, 0.28, 0));
  } else if (id === 'icesphere') {
    g.add(sph(0.12, 0x00bfff, 0, 0, 0));
  } else if (id === 'artifact') {
    g.add(box(0.15, 0.15, 0.15, 0x9400d3, 0, 0, 0));
    g.add(sph(0.08, 0xff00ff, 0, 0.12, 0));
  }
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
