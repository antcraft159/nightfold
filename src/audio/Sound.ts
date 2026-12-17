export type Cue =
  | 'swap' | 'reject' | 'ruler' | 'dash' | 'press' | 'fold' | 'patch' | 'summon' | 'beacon' | 'center'
  | 'cloth' | 'chime' | 'snap' | 'hit' | 'shell' | 'slam' | 'tick' | 'stagger' | 'unlock' | 'fall' | 'win' | 'lose' | 'boss';

/** 같은 소리가 겹쳐 시끄러워지지 않게 두는 최소 간격(초) */
const GAP: Partial<Record<Cue, number>> = { hit: 0.07, shell: 0.1, reject: 0.15 };

/** 효과음은 모두 Web Audio 로 그 자리에서 합성한다. 첫 사용자 동작 뒤에만 켜진다. */
export class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private last = new Map<Cue, number>();
  private _muted: boolean;

  constructor(muted: boolean) {
    this._muted = muted;
  }
  get muted(): boolean {
    return this._muted;
  }
  set muted(v: boolean) {
    this._muted = v;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(v ? 0 : 0.5, this.ctx.currentTime, 0.01);
  }
  /** 버튼을 누른 처리 안에서 부른다. */
  unlock(): void {
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext();
        this.out = this.ctx.createGain();
        this.out.gain.value = this._muted ? 0 : 0.5;
        this.out.connect(this.ctx.destination);
        this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
        const d = this.noise.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      }
      if (this.ctx.state !== 'running') void this.ctx.resume().catch(() => {});
    } catch {
      this.ctx = null; // 소리를 못 쓰는 환경에서도 전투는 그대로 진행한다.
    }
  }

  private tone(freq: number, to: number, dur: number, vol: number, type: OscillatorType, at = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.out!);
    o.start(t);
    o.stop(t + dur + 0.02);
  }
  private rustle(freq: number, to: number, dur: number, vol: number, q = 1, at = 0): void {
    const c = this.ctx!;
    const t = c.currentTime + at;
    const n = c.createBufferSource();
    n.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    n.connect(f).connect(g).connect(this.out!);
    n.start(t, Math.random() * 0.5);
    n.stop(t + dur + 0.02);
  }

  play(cue: Cue): void {
    if (!this.ctx || this._muted || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;
    if (now - (this.last.get(cue) ?? -1) < (GAP[cue] ?? 0.03)) return;
    this.last.set(cue, now);
    switch (cue) {
      case 'ruler': this.tone(420, 180, 0.09, 0.5, 'triangle'); this.rustle(1800, 900, 0.05, 0.3); break;
      case 'dash': this.rustle(700, 3200, 0.22, 0.5, 2); this.tone(300, 620, 0.16, 0.12, 'square'); break;
      case 'press': this.tone(130, 55, 0.2, 0.8, 'sine'); this.rustle(900, 300, 0.1, 0.6); this.rustle(2600, 1500, 0.04, 0.4, 1, 0.07); break;
      case 'fold': this.rustle(2400, 900, 0.13, 0.9, 1.5); this.rustle(3000, 1100, 0.15, 0.9, 1.5, 0.16); break;
      case 'patch': this.rustle(900, 1400, 0.2, 0.5, 0.7); this.tone(330, 340, 0.25, 0.14, 'sine'); break;
      case 'swap': this.rustle(1500, 2600, 0.07, 0.35); break;
      case 'reject': this.tone(150, 120, 0.08, 0.2, 'square'); break;
      case 'summon': this.tone(260, 200, 0.07, 0.35, 'triangle'); this.rustle(1200, 800, 0.06, 0.25); break;
      case 'beacon': this.tone(660, 660, 0.35, 0.25, 'sine'); this.tone(990, 990, 0.5, 0.18, 'sine', 0.1); break;
      case 'center': [392, 494, 587].forEach((f, i) => this.tone(f, f, 0.3, 0.22, 'triangle', i * 0.1)); break;
      case 'cloth': this.rustle(700, 1600, 0.24, 0.5, 0.8); break;
      case 'chime': this.tone(880, 880, 0.4, 0.2, 'sine'); this.tone(1320, 1320, 0.45, 0.12, 'sine', 0.07); break;
      case 'snap': this.rustle(3200, 1200, 0.06, 0.6, 2); this.tone(520, 240, 0.08, 0.3, 'triangle'); break;
      case 'hit': this.rustle(1600, 700, 0.045, 0.22); break;
      case 'shell': this.tone(110, 45, 0.22, 0.55, 'sine'); this.rustle(600, 200, 0.18, 0.4); break;
      case 'slam': this.tone(90, 32, 0.45, 1, 'sine'); this.rustle(500, 120, 0.35, 0.8); break;
      case 'tick': this.tone(140, 95, 0.05, 0.3, 'sawtooth'); break;
      case 'stagger': this.tone(500, 120, 0.4, 0.3, 'sawtooth'); this.rustle(3000, 600, 0.35, 0.5); break;
      case 'boss': this.tone(82, 78, 0.9, 0.5, 'sawtooth'); this.tone(123, 117, 0.9, 0.3, 'sawtooth', 0.12); break;
      case 'unlock': this.tone(220, 440, 0.1, 0.4, 'square'); this.tone(660, 880, 0.35, 0.22, 'triangle', 0.12); break;
      case 'fall': this.rustle(1400, 250, 0.35, 0.5); break;
      case 'win': [392, 494, 587, 784].forEach((f, i) => this.tone(f, f, 0.45, 0.24, 'triangle', i * 0.14)); break;
      case 'lose': [330, 277, 220].forEach((f, i) => this.tone(f, f * 0.97, 0.5, 0.24, 'triangle', i * 0.2)); break;
    }
  }
  /** 전투를 떠나면 소리 장치를 놓아준다. 다음 unlock 때 다시 만든다. */
  dispose(): void {
    void this.ctx?.close().catch(() => {});
    this.ctx = this.out = this.noise = null;
    this.last.clear();
  }
}
