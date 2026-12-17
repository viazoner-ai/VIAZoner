// Ввод: клавиатура + мышь (pointer lock). Все слушатели снимаются в dispose().
export class Input {
  keys = new Set<string>();
  mouseDX = 0;
  mouseDY = 0;
  mouseDown = false;
  wheel = 0;
  locked = false;

  private onKeyDown = (e: KeyboardEvent) => {
    if (e.code === 'Space') e.preventDefault();
    this.keys.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.code);
  private onBlur = () => this.keys.clear();
  private onMouseDown = (e: MouseEvent) => { if (e.button === 0) this.mouseDown = true; };
  private onMouseUp = (e: MouseEvent) => { if (e.button === 0) this.mouseDown = false; };
  private onWheel = (e: WheelEvent) => { this.wheel += Math.sign(e.deltaY); };
  private onLockChange = () => { this.locked = document.pointerLockElement === this.el; };
  private onMouseMove = (e: MouseEvent) => {
    if (!this.locked) return;
    this.mouseDX += e.movementX;
    this.mouseDY += e.movementY;
  };

  constructor(private el: HTMLElement) {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    el.addEventListener('mousedown', this.onMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('wheel', this.onWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.onLockChange);
    document.addEventListener('mousemove', this.onMouseMove);
  }

  requestLock() {
    try { (this.el.requestPointerLock as any)?.(); } catch { /* ignore */ }
  }

  exitLock() {
    try { document.exitPointerLock?.(); } catch { /* ignore */ }
  }

  consumeMouse(): [number, number] {
    const r: [number, number] = [this.mouseDX, this.mouseDY];
    this.mouseDX = 0; this.mouseDY = 0;
    return r;
  }

  consumeWheel(): number {
    const w = this.wheel; this.wheel = 0; return w;
  }

  isDown(code: string) { return this.keys.has(code); }
  pressed(code: string) { return this.keys.has(code); }

  dispose() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.el.removeEventListener('mousedown', this.onMouseDown);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('wheel', this.onWheel);
    document.removeEventListener('pointerlockchange', this.onLockChange);
    document.removeEventListener('mousemove', this.onMouseMove);
    this.exitLock();
    this.keys.clear();
    this.mouseDown = false;
  }
}
