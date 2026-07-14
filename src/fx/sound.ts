/** Tiny WebAudio synth — every sound is generated, no audio assets. */

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
  delay?: number;
}

interface NoiseOpts {
  gain?: number;
  freq?: number;
  q?: number;
  filter?: BiquadFilterType;
  delay?: number;
}

class Synth {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastClack = 0;

  /** Call from a user gesture (title click) to satisfy autoplay policy. */
  unlock(): void {
    this.ensure();
  }

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private tone(freq: number, dur: number, opts: ToneOpts = {}): void {
    const ctx = this.ensure();
    if (!ctx || !this.master) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
    }
    const peak = opts.gain ?? 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, opts: NoiseOpts = {}): void {
    const ctx = this.ensure();
    if (!ctx || !this.master || !this.noiseBuf) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = opts.filter ?? 'bandpass';
    f.frequency.value = opts.freq ?? 2500;
    f.Q.value = opts.q ?? 0.8;
    const g = ctx.createGain();
    const peak = opts.gain ?? 0.15;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  /** Cue strike; power 0..1. */
  strike(power: number): void {
    this.noise(0.06, { gain: 0.1 + 0.22 * power, freq: 2200, filter: 'highpass' });
    this.tone(150 + 60 * power, 0.06, { type: 'triangle', gain: 0.12 });
  }

  /** Ball-ball clack; intensity 0..1. Rate-limited so breaks don't crackle. */
  clack(intensity: number): void {
    const now = performance.now();
    if (now - this.lastClack < 45) return;
    this.lastClack = now;
    const v = Math.min(1, intensity);
    this.noise(0.03, { gain: 0.05 + 0.25 * v, freq: 3600, q: 1.2 });
    this.tone(1900, 0.025, { type: 'square', gain: 0.03 + 0.08 * v });
  }

  /** Rail thud. */
  thud(intensity: number): void {
    this.tone(105, 0.08, { type: 'sine', gain: 0.05 + 0.14 * Math.min(1, intensity) });
  }

  /** Ball drops. i = how many balls already potted this shot (pitch climbs). */
  pot(i: number): void {
    const p = Math.pow(1.13, Math.min(i, 8));
    this.tone(180 * p, 0.16, { type: 'sine', gain: 0.32, slideTo: 62 });
    this.noise(0.07, { gain: 0.16, freq: 750, filter: 'lowpass' });
    this.tone(540 * p, 0.1, { type: 'triangle', gain: 0.1, delay: 0.05 });
  }

  cash(): void {
    this.tone(1046, 0.06, { type: 'square', gain: 0.07 });
    this.tone(1568, 0.09, { type: 'square', gain: 0.07, delay: 0.06 });
  }

  scratch(): void {
    this.tone(300, 0.3, { type: 'sawtooth', gain: 0.16, slideTo: 80 });
  }

  pressure(): void {
    this.tone(230, 0.22, { type: 'sawtooth', gain: 0.1, slideTo: 150 });
    this.tone(115, 0.3, { type: 'sine', gain: 0.14, slideTo: 78, delay: 0.04 });
  }

  scoreLand(big: boolean): void {
    this.tone(660, 0.06, { type: 'triangle', gain: 0.12 });
    if (big) {
      this.tone(880, 0.08, { type: 'triangle', gain: 0.12, delay: 0.05 });
      this.tone(1320, 0.12, { type: 'triangle', gain: 0.1, delay: 0.1 });
    }
  }

  click(): void {
    this.tone(720, 0.04, { type: 'square', gain: 0.05 });
  }

  buy(): void {
    this.cash();
    this.tone(523, 0.08, { type: 'triangle', gain: 0.1, delay: 0.1 });
  }

  win(): void {
    [523, 659, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.16, { type: 'triangle', gain: 0.14, delay: i * 0.11 })
    );
  }

  lose(): void {
    [330, 262, 196, 131].forEach((f, i) =>
      this.tone(f, 0.28, { type: 'sawtooth', gain: 0.09, delay: i * 0.18 })
    );
  }
}

export const snd = new Synth();
