// Полоска здоровья над монстром: два спрайта (фон и заливка), всегда лицом к камере.
import * as THREE from 'three';

export interface HealthBar {
  group: THREE.Group;
  fill: THREE.Sprite;
  offsetY: number;
}

const WIDTH = 1;
const HEIGHT = 0.14;

function sprite(color: number, opacity: number, depthTest: boolean) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({ color, transparent: true, opacity, depthWrite: false, depthTest })
  );
  return s;
}

/**
 * @param height высота модели: полоска висит чуть выше головы
 */
export function createHealthBar(height = 1.8, isBoss = false): HealthBar {
  const group = new THREE.Group();
  const w = isBoss ? WIDTH * 2.2 : WIDTH;
  const h = isBoss ? HEIGHT * 1.6 : HEIGHT;

  const bg = sprite(0x000000, 0.55, true);
  bg.scale.set(w + 0.06, h + 0.05, 1);
  const fill = sprite(0x4ade80, 0.95, true);
  fill.scale.set(w, h, 1);
  // рамка снизу, чтобы полоска читалась на светлом фоне
  const frame = sprite(0x111111, 0.35, true);
  frame.scale.set(w + 0.1, h + 0.1, 1);
  frame.renderOrder = -1;
  bg.renderOrder = 0;
  fill.renderOrder = 1;

  group.add(frame, bg, fill);
  group.position.y = height + 0.45;
  group.visible = false;
  group.userData.width = w;
  return { group, fill, offsetY: height + 0.45 };
}

/** Обновить заливку под текущее здоровье; цвет — от зелёного к красному. */
export function setHealthBarRatio(bar: HealthBar, ratio: number) {
  const r = Math.max(0, Math.min(1, ratio));
  const w = bar.group.userData.width as number;
  bar.fill.scale.x = Math.max(0.001, w * r);
  // сдвигаем влево, чтобы полоска «убывала» справа
  bar.fill.position.x = -(w * (1 - r)) / 2;
  const mat = bar.fill.material as THREE.SpriteMaterial;
  if (r > 0.6) mat.color.setHex(0x4ade80);
  else if (r > 0.3) mat.color.setHex(0xfacc15);
  else mat.color.setHex(0xef4444);
}

export function disposeHealthBar(bar: HealthBar) {
  bar.group.traverse((o) => {
    if (o instanceof THREE.Sprite) {
      (o.material as THREE.SpriteMaterial).dispose();
      o.geometry?.dispose?.();
    }
  });
  bar.group.removeFromParent();
}
