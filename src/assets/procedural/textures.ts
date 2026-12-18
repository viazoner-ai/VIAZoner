// Процедурные текстуры без внешних ассетов: генерируются в типизированные массивы
// (THREE.DataTexture), поэтому работают и в браузере, и в headless-тестах (jsdom без canvas).
import * as THREE from 'three';

export type SurfaceKind =
  | 'grain'
  | 'stone'
  | 'brick'
  | 'wood'
  | 'metal'
  | 'ice'
  | 'bone'
  | 'sand'
  | 'grass'
  | 'dirt'
  | 'moss'
  | 'rust'
  | 'rock'
  | 'cloth'
  | 'path'
  | 'road'
  | 'water'
  | 'swamp'
  | 'pavement';

const SIZE = 128;

/** Детерминированный ГПСЧ, чтобы текстуры были одинаковыми от запуска к запуску. */
function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Сглаженный (value) шум: сетка + билинейная интерполяция, с заворотом по краям. */
function valueNoise(seed: number, cells: number) {
  const rnd = mulberry32(seed);
  const grid = new Float32Array(cells * cells);
  for (let i = 0; i < grid.length; i++) grid[i] = rnd();
  const at = (x: number, y: number) => grid[((y % cells) + cells) % cells * cells + (((x % cells) + cells) % cells)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => {
    const x = u * cells;
    const y = v * cells;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = smooth(x - x0);
    const fy = smooth(y - y0);
    const a = at(x0, y0);
    const b = at(x0 + 1, y0);
    const c = at(x0, y0 + 1);
    const d = at(x0 + 1, y0 + 1);
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
}

/** Фрактальный шум из нескольких октав. */
function fbm(seed: number, octaves = 4) {
  const layers = [1, 2, 4, 8, 16].slice(0, octaves).map((cells, i) => ({
    n: valueNoise(seed + i * 977, cells),
    amp: 1 / Math.pow(2, i),
  }));
  const total = layers.reduce((s, l) => s + l.amp, 0);
  return (u: number, v: number) => layers.reduce((s, l) => s + l.n(u, v) * l.amp, 0) / total;
}

/** Карта высот 0..1 для каждого типа поверхности. */
function heightMap(kind: SurfaceKind, seed: number): Float32Array {
  const out = new Float32Array(SIZE * SIZE);
  const rnd = mulberry32(seed);
  const coarse = fbm(seed, 3);
  const fine = fbm(seed + 31, 5);
  const speckle = fbm(seed + 77, 5);

  // параметры «кирпичной» кладки и досок считаем один раз
  const brickRows = 8;
  const bricksPerRow = 4;

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const u = x / SIZE;
      const v = y / SIZE;
      let h = 0.5;

      switch (kind) {
        case 'grain': {
          h = 0.5 + (fine(u, v) - 0.5) * 0.6;
          break;
        }
        case 'stone':
        case 'rock': {
          const n = coarse(u, v) * 0.5 + fine(u, v) * 0.5;
          const cracks = Math.abs(Math.sin((u * 7 + n * 3) * Math.PI)) < 0.08 ? -0.25 : 0;
          h = n + cracks;
          const sp = speckle(u, v);
          if (sp > 0.78) h += 0.2; else if (sp < 0.18) h -= 0.16;
          break;
        }
        case 'brick': {
          const row = Math.floor(v * brickRows);
          const offset = row % 2 ? 0.5 / bricksPerRow : 0;
          const bx = (u * bricksPerRow + offset) % 1;
          const by = (v * brickRows) % 1;
          const mortar = bx < 0.06 || bx > 0.94 || by < 0.12 || by > 0.88;
          const worn = fine(u, v) * 0.25 + coarse(u, v) * 0.15;
          h = mortar ? 0.25 + worn * 0.3 : 0.72 + worn - (rnd() > 0.97 ? 0.15 : 0);
          break;
        }
        case 'wood': {
          const grain = Math.sin((u * 26 + coarse(u, v) * 4) * Math.PI) * 0.5 + 0.5;
          const rings = Math.sin((u * 3.5 + v * 0.6) * Math.PI * 2) * 0.5 + 0.5;
          h = 0.35 + grain * 0.35 + rings * 0.2 + (fine(u, v) - 0.5) * 0.15;
          break;
        }
        case 'metal': {
          const brushed = Math.sin(v * 220) * 0.5 + 0.5;
          h = 0.55 + brushed * 0.2 + (fine(u, v) - 0.5) * 0.25;
          break;
        }
        case 'ice': {
          const n = coarse(u, v);
          const crack = Math.abs(Math.sin((u * 4 + v * 3 + n * 2) * Math.PI * 3)) < 0.06 ? -0.35 : 0;
          const crack2 = Math.abs(Math.sin((u * 2 + v * 5 + n) * Math.PI * 4)) < 0.05 ? -0.25 : 0;
          h = 0.55 + n * 0.35 + crack + crack2;
          break;
        }
        case 'bone': {
          h = 0.62 + (coarse(u, v) - 0.5) * 0.35 + (fine(u, v) - 0.5) * 0.2;
          if (speckle(u, v) > 0.88) h -= 0.2;
          break;
        }
        case 'sand': {
          const ripple = Math.sin((u * 9 + v * 2.5 + coarse(u, v) * 2) * Math.PI) * 0.5 + 0.5;
          h = 0.5 + ripple * 0.25 + (fine(u, v) - 0.5) * 0.3;
          break;
        }
        case 'grass':
        case 'moss': {
          const patches = coarse(u, v);
          h = 0.4 + patches * 0.3 + (speckle(u, v) - 0.5) * 0.5;
          break;
        }
        case 'dirt': {
          h = 0.45 + (coarse(u, v) - 0.5) * 0.6 + (fine(u, v) - 0.5) * 0.25;
          if (speckle(u, v) > 0.9) h += 0.2;
          break;
        }
        case 'rust': {
          const n = coarse(u, v);
          h = 0.4 + n * 0.4 + (speckle(u, v) - 0.5) * 0.35;
          break;
        }
        case 'path': {
          // утоптанная тропа: мелкая крошка и камешки
          h = 0.45 + (fine(u, v) - 0.5) * 0.5 + (coarse(u, v) - 0.5) * 0.3;
          if (speckle(u, v) > 0.9) h += 0.25;
          break;
        }
        case 'road': {
          // булыжная мостовая: сетка круглых камней со швами
          const sx = (u * 7) % 1;
          const sy = (v * 7) % 1;
          const d1 = Math.hypot(sx - 0.5, sy - 0.5);
          const joint = d1 > 0.42 ? -0.35 : 0;
          h = 0.65 + (1 - Math.min(1, d1 * 2)) * 0.25 + (fine(u, v) - 0.5) * 0.2 + joint;
          break;
        }
        case 'pavement': {
          // крупные плиты
          const gx = (u * 3) % 1;
          const gy = (v * 3) % 1;
          const joint = gx < 0.04 || gy < 0.04 ? -0.3 : 0;
          h = 0.7 + (fine(u, v) - 0.5) * 0.18 + joint;
          break;
        }
        case 'water': {
          // рябь: две системы волн
          const w1 = Math.sin((u * 6 + Math.sin(v * 4) * 0.6) * Math.PI * 2) * 0.5 + 0.5;
          const w2 = Math.sin((v * 9 + u * 2) * Math.PI * 2) * 0.5 + 0.5;
          h = 0.45 + w1 * 0.25 + w2 * 0.2 + (fine(u, v) - 0.5) * 0.1;
          break;
        }
        case 'swamp': {
          // болото: тёмные окна воды и пузыри
          const bubbles = speckle(u, v);
          const pools = coarse(u, v);
          h = 0.35 + pools * 0.3 + (bubbles > 0.86 ? 0.25 : 0) + (fine(u, v) - 0.5) * 0.25;
          break;
        }
        case 'cloth': {
          const weave = (Math.sin(u * SIZE * 1.6) * Math.sin(v * SIZE * 1.6)) * 0.5 + 0.5;
          h = 0.45 + weave * 0.25 + (fine(u, v) - 0.5) * 0.2;
          break;
        }
      }
      out[y * SIZE + x] = h;
    }
  }
  // растягиваем диапазон: у разных поверхностей он выходит очень разным
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < out.length; i++) { if (out[i] < min) min = out[i]; if (out[i] > max) max = out[i]; }
  const span = max - min || 1;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - min) / span;
  return out;
}

function toDataTexture(data: Uint8Array, srgb: boolean): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipMapLinearFilter;
  tex.generateMipmaps = true;
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/** Карта высот → нормали (собель по соседям). */
function normalTexture(height: Float32Array, strength: number): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const at = (x: number, y: number) => height[((y + SIZE) % SIZE) * SIZE + ((x + SIZE) % SIZE)];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * SIZE + x) * 4;
      data[i] = Math.round(((-dx / len) * 0.5 + 0.5) * 255);
      data[i + 1] = Math.round(((-dy / len) * 0.5 + 0.5) * 255);
      data[i + 2] = Math.round(((1 / len) * 0.5 + 0.5) * 255);
      data[i + 3] = 255;
    }
  }
  return toDataTexture(data, false);
}

/** Карта шероховатости: тёмные участки «глянцевые», светлые — шершавые. */
function roughnessTexture(height: Float32Array, base = 0.9): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let i = 0; i < height.length; i++) {
    const v = Math.round(Math.min(1, Math.max(0.25, base + (height[i] - 0.5) * 0.35)) * 255);
    data[i * 4] = v;
    data[i * 4 + 1] = v;
    data[i * 4 + 2] = v;
    data[i * 4 + 3] = 255;
  }
  return toDataTexture(data, false);
}

/** Базовый цвет поверхности (умножается на цвет материала — тон задаём в материале). */
function albedoTexture(height: Float32Array, kind: SurfaceKind): THREE.DataTexture {
  const data = new Uint8Array(SIZE * SIZE * 4);
  const warm = kind === 'wood' || kind === 'rust' || kind === 'dirt' ? 1.0 : 0;
  const cool = kind === 'ice' || kind === 'metal' || kind === 'cloth' ? 1.0 : 0;
  const green = kind === 'grass' || kind === 'moss' || kind === 'swamp' ? 1.0 : 0;
  const blue = kind === 'water' ? 1.0 : 0;
  for (let i = 0; i < height.length; i++) {
    const h = height[i];
    const shade = 0.42 + h * 0.95; // 0.42..1.37 — заметный разброс, а не «однотонная плёнка»
    const r = Math.min(255, Math.round(shade * 255 * (1 + warm * 0.06 - green * 0.04 - blue * 0.12)));
    const g = Math.min(255, Math.round(shade * 255 * (1 + warm * 0.02 + green * 0.05 + blue * 0.02)));
    const b = Math.min(255, Math.round(shade * 255 * (1 + cool * 0.05 - warm * 0.02 - green * 0.03 + blue * 0.18)));
    const j = i * 4;
    data[j] = r;
    data[j + 1] = g;
    data[j + 2] = b;
    data[j + 3] = 255;
  }
  return toDataTexture(data, true);
}

export interface SurfaceSet {
  map: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
}

const cache = new Map<string, SurfaceSet>();

/** Кешированный набор карт (albedo/normal/roughness) для типа поверхности и повтора. */
export function getSurface(kind: SurfaceKind, repeat = 1): SurfaceSet {
  const key = `${kind}:${repeat}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const seed = Array.from(kind).reduce((s, ch) => (s * 31 + ch.charCodeAt(0)) | 0, 7) >>> 0;
  const height = heightMap(kind, seed);
  const set: SurfaceSet = {
    map: albedoTexture(height, kind),
    normalMap: normalTexture(height, kind === 'metal' || kind === 'ice' ? 1.6 : 3.2),
    roughnessMap: roughnessTexture(height, kind === 'ice' ? 0.45 : kind === 'metal' ? 0.5 : 0.95),
  };
  for (const t of [set.map, set.normalMap, set.roughnessMap]) t.repeat.set(repeat, repeat);
  cache.set(key, set);
  return set;
}

/** Карта «тема уровня → поверхность» для пола и стен. */
export function surfaceForTheme(theme: string): { floor: SurfaceKind; wall: SurfaceKind } {
  switch (theme) {
    case 'forest':
      return { floor: 'grass', wall: 'rock' };
    case 'swamp':
      return { floor: 'swamp', wall: 'wood' };
    case 'bones':
      return { floor: 'bone', wall: 'stone' };
    case 'desert':
      return { floor: 'sand', wall: 'stone' };
    case 'fortress':
      return { floor: 'pavement', wall: 'brick' };
    case 'dungeon':
      return { floor: 'stone', wall: 'brick' };
    case 'ice':
      return { floor: 'ice', wall: 'ice' };
    case 'final':
      return { floor: 'rock', wall: 'stone' };
    default:
      return { floor: 'dirt', wall: 'stone' };
  }
}

/** Готовый материал поверхности: цвет задаётся тоном, фактуру дают процедурные карты. */
/** Вода/болото: полупрозрачная поверхность с блеском. */
export function waterMaterial(kind: SurfaceKind, repeat = 4): THREE.MeshStandardMaterial {
  const m = surfaceMaterial(kind, 0xffffff, repeat, {
    transparent: true,
    opacity: kind === 'swamp' ? 0.9 : 0.78,
    roughness: kind === 'swamp' ? 0.55 : 0.12,
    metalness: 0.25,
  });
  return m;
}

export function surfaceMaterial(
  kind: SurfaceKind,
  color: number,
  repeat = 1,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {}
): THREE.MeshStandardMaterial {
  const set = getSurface(kind, repeat);
  return new THREE.MeshStandardMaterial({
    color,
    map: set.map,
    normalMap: set.normalMap,
    roughnessMap: set.roughnessMap,
    roughness: 1,
    metalness: kind === 'metal' ? 0.45 : kind === 'ice' ? 0.05 : 0.02,
    normalScale: new THREE.Vector2(kind === 'ice' || kind === 'metal' ? 0.5 : 0.9, kind === 'ice' || kind === 'metal' ? 0.5 : 0.9),
    ...opts,
  });
}

let edgeAlpha: THREE.DataTexture | null = null;

/** Мягкая кромка для покрытий (трава/дорога/вода не обрываются прямоугольником). */
export function getEdgeAlpha(): THREE.DataTexture {
  if (edgeAlpha) return edgeAlpha;
  const N = 64;
  const data = new Uint8Array(N * N * 4);
  const fade = 0.22; // доля края, на которой альфа уходит в 0
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = x / (N - 1);
      const v = y / (N - 1);
      const dx = Math.min(u, 1 - u);
      const dy = Math.min(v, 1 - v);
      const d = Math.min(dx, dy) / fade;
      const a = Math.max(0, Math.min(1, d));
      const smooth = a * a * (3 - 2 * a);
      const i = (y * N + x) * 4;
      const c = 255;
      data[i] = c; data[i + 1] = c; data[i + 2] = c;
      data[i + 3] = Math.round(smooth * 255);
    }
  }
  edgeAlpha = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
  edgeAlpha.wrapS = THREE.ClampToEdgeWrapping;
  edgeAlpha.wrapT = THREE.ClampToEdgeWrapping;
  edgeAlpha.needsUpdate = true;
  return edgeAlpha;
}

/** Мелкое зерно для моделей: убирает «пластиковую» гладкость на всех мешах. */
export function grainMaterial(
  color: number,
  opts: Partial<THREE.MeshStandardMaterialParameters> = {}
): THREE.MeshStandardMaterial {
  const set = getSurface('grain', 2);
  return new THREE.MeshStandardMaterial({
    color,
    map: set.map,
    normalMap: set.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughness: 0.9,
    metalness: 0.03,
    ...opts,
  });
}

/** Материал по «роли» объекта в модели. */
export function roleMaterial(role: 'skin' | 'cloth' | 'armor' | 'bone' | 'wood' | 'stone' | 'metal' | 'magic', color: number) {
  switch (role) {
    case 'cloth':
      return grainMaterial(color, { map: getSurface('cloth', 3).map, normalMap: getSurface('cloth', 3).normalMap, roughness: 1 });
    case 'armor':
    case 'metal':
      return surfaceMaterial('metal', color, 2, { roughness: 0.55 });
    case 'bone':
      return surfaceMaterial('bone', color, 2);
    case 'wood':
      return surfaceMaterial('wood', color, 2);
    case 'stone':
      return surfaceMaterial('stone', color, 2);
    case 'magic':
      return grainMaterial(color, { emissive: color, emissiveIntensity: 0.45, roughness: 0.4 });
    default:
      return grainMaterial(color);
  }
}

export const TEXTURE_KINDS: SurfaceKind[] = [
  'grain', 'stone', 'brick', 'wood', 'metal', 'ice', 'bone', 'sand', 'grass', 'dirt', 'moss', 'rust', 'rock', 'cloth',
  'path', 'road', 'water', 'swamp', 'pavement',
];
