// Синтез SFX через Web Audio API (без ассетов)
export class GameAudio {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;

  init() {
    if (this.ctx) return;
    try {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.35;
      this.master.connect(this.ctx.destination);
    } catch { /* ignore */ }
  }

  private tone(freq: number, dur: number, type: OscillatorType = 'square', vol = 0.5, slide = 0) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur);
  }

  private noise(dur: number, vol = 0.4, freq = 800) {
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buf;
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq;
    const g = this.ctx.createGain(); g.gain.value = vol;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t);
  }

  shoot() { this.noise(0.08, 0.3, 2000); this.tone(300, 0.08, 'square', 0.2, -150); }
  magic() { this.tone(600, 0.15, 'sine', 0.3, 400); }
  hit() { this.noise(0.06, 0.35, 900); }
  hurt() { this.tone(140, 0.2, 'sawtooth', 0.4, -60); }
  lever() { this.tone(220, 0.12, 'square', 0.4); setTimeout(() => this.tone(440, 0.15, 'square', 0.4), 120); }
  portal() { this.tone(300, 0.6, 'sine', 0.4, 600); }
  pickup() { this.tone(660, 0.1, 'sine', 0.35); setTimeout(() => this.tone(880, 0.12, 'sine', 0.35), 90); }
  page() { this.tone(523, 0.12, 'sine', 0.35); setTimeout(() => this.tone(659, 0.12, 'sine', 0.35), 110); setTimeout(() => this.tone(784, 0.2, 'sine', 0.35), 220); }
  boss() { this.tone(80, 0.8, 'sawtooth', 0.5, -30); this.noise(0.5, 0.3, 300); }
  death() { this.tone(200, 0.8, 'sawtooth', 0.4, -150); }
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone(f, 0.25, 'sine', 0.35), i * 140)); }
  crystal() { this.tone(880, 0.2, 'sine', 0.35, 300); }
  explosion() { this.noise(0.4, 0.5, 500); this.tone(90, 0.4, 'sine', 0.5, -50); }
  close() {
    try { this.ctx?.close(); } catch { /* ignore */ }
    this.ctx = null; this.master = null;
  }

  freeze() { this.tone(1200, 0.25, 'sine', 0.3, -600); }
  potion() { this.tone(400, 0.15, 'sine', 0.3, 200); }
}
