/** Tiny WebAudio synth — every sound and the ambient bar track are generated,
 *  no audio assets. Two buses: music and SFX, with user-facing volumes. */
import { loadSettings } from '../systems/save';

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  slideTo?: number;
  delay?: number;
  attack?: number;
  bus?: 'sfx' | 'music';
  filterFreq?: number;
}

interface NoiseOpts {
  gain?: number;
  freq?: number;
  q?: number;
  filter?: BiquadFilterType;
  delay?: number;
  bus?: 'sfx' | 'music';
}

/** Mellow A-minor lo-fi progression: Am7, Fmaj7, Dm7, Em7 (roots + voicings). */
const PROG: { root: number; chord: number[] }[] = [
  { root: 55.0, chord: [220.0, 261.63, 329.63, 392.0] }, // Am7
  { root: 43.65, chord: [174.61, 220.0, 261.63, 329.63] }, // Fmaj7
  { root: 36.71, chord: [146.83, 174.61, 220.0, 261.63] }, // Dm7
  { root: 41.2, chord: [164.81, 196.0, 246.94, 293.66] } // Em7
];
const BPM = 74;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;
const CHORD_BARS = 2;

class Synth {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastClack = 0;
  private musicTimer: number | null = null;
  private musicNext = 0; // next chord start, in ctx time
  private musicStep = 0;
  private volumes = loadSettings();

  /** Call from a user gesture to satisfy autoplay policy. */
  unlock(): void {
    this.ensure();
  }

  setVolumes(music: number, sfx: number): void {
    this.volumes = { music, sfx };
    if (this.musicBus) this.musicBus.gain.value = music * 0.5;
    if (this.sfxBus) this.sfxBus.gain.value = sfx * 0.6;
  }

  private ensure(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.volumes.sfx * 0.6;
      this.sfxBus.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.volumes.music * 0.5;
      this.musicBus.connect(this.ctx.destination);
      const len = this.ctx.sampleRate;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }

  private bus(name: 'sfx' | 'music'): GainNode | null {
    return name === 'music' ? this.musicBus : this.sfxBus;
  }

  private tone(freq: number, dur: number, opts: ToneOpts = {}): void {
    const ctx = this.ensure();
    const bus = this.bus(opts.bus ?? 'sfx');
    if (!ctx || !bus) return;
    const t0 = ctx.currentTime + (opts.delay ?? 0);
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = opts.type ?? 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    if (opts.slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, opts.slideTo), t0 + dur);
    }
    const peak = opts.gain ?? 0.15;
    const attack = opts.attack ?? 0.008;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    let head: AudioNode = osc;
    if (opts.filterFreq) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = opts.filterFreq;
      osc.connect(f);
      head = f;
    }
    head.connect(g);
    g.connect(bus);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  private noise(dur: number, opts: NoiseOpts = {}): void {
    const ctx = this.ensure();
    const bus = this.bus(opts.bus ?? 'sfx');
    if (!ctx || !bus || !this.noiseBuf) return;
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
    src.connect(f).connect(g).connect(bus);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // ------------------------------------------------------------------ music

  /** Ambient jazzy lo-fi loop: soft chord pad, lazy bass, brushed hats. */
  startMusic(): void {
    const ctx = this.ensure();
    if (!ctx || this.musicTimer !== null) return;
    this.musicNext = ctx.currentTime + 0.15;
    this.musicStep = 0;
    const lookahead = () => {
      if (!this.ctx) return;
      while (this.musicNext < this.ctx.currentTime + 0.6) {
        this.scheduleChord(this.musicNext, this.musicStep % PROG.length);
        this.musicNext += BAR * CHORD_BARS;
        this.musicStep++;
      }
    };
    lookahead();
    this.musicTimer = window.setInterval(lookahead, 250);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private scheduleChord(t0: number, idx: number): void {
    const ctx = this.ctx;
    const bus = this.musicBus;
    if (!ctx || !bus) return;
    const { root, chord } = PROG[idx];
    const dur = BAR * CHORD_BARS;

    // pad: detuned triangles through a lazy lowpass
    for (const f of chord) {
      for (const det of [-2.5, 2.5]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = f;
        osc.detune.value = det;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 850;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.028, t0 + 1.1);
        g.gain.setValueAtTime(0.028, t0 + dur - 1.2);
        g.gain.linearRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(lp).connect(g).connect(bus);
        osc.start(t0);
        osc.stop(t0 + dur + 0.1);
      }
    }

    // bass: root on beat 1, fifth-ish on the lazy 3-and
    const bassNotes = [
      { f: root, at: 0, len: BEAT * 1.6 },
      { f: root * 1.5, at: BEAT * 2.55, len: BEAT * 1.2 },
      { f: root, at: BAR, len: BEAT * 1.6 },
      { f: root * 2, at: BAR + BEAT * 2.55, len: BEAT * 1.1 }
    ];
    for (const n of bassNotes) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = n.f * 2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0 + n.at);
      g.gain.exponentialRampToValueAtTime(0.085, t0 + n.at + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + n.at + n.len);
      osc.connect(g).connect(bus);
      osc.start(t0 + n.at);
      osc.stop(t0 + n.at + n.len + 0.1);
    }

    // brushed hats on the off-beats, occasionally dropped
    if (this.noiseBuf) {
      for (let b = 0; b < 4 * CHORD_BARS; b++) {
        if (Math.random() < 0.22) continue;
        const at = t0 + b * BEAT + BEAT * 0.5 + (Math.random() - 0.5) * 0.02;
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuf;
        const f = ctx.createBiquadFilter();
        f.type = 'bandpass';
        f.frequency.value = 6200;
        f.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.014, at + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
        src.connect(f).connect(g).connect(bus);
        src.start(at);
        src.stop(at + 0.12);
      }
    }
  }

  // ------------------------------------------------------------------- sfx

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

  hover(): void {
    this.tone(520, 0.035, { type: 'sine', gain: 0.035 });
  }

  click(): void {
    this.tone(720, 0.04, { type: 'square', gain: 0.05 });
  }

  buy(): void {
    this.cash();
    this.tone(523, 0.08, { type: 'triangle', gain: 0.1, delay: 0.1 });
  }

  /** Break minigame result: 2 = perfect, 1 = good, 0 = weak. */
  breakResult(quality: number): void {
    if (quality === 2) {
      [784, 988, 1318].forEach((f, i) => this.tone(f, 0.1, { type: 'triangle', gain: 0.13, delay: i * 0.07 }));
    } else if (quality === 1) {
      this.tone(660, 0.1, { type: 'triangle', gain: 0.11 });
    } else {
      this.tone(220, 0.18, { type: 'sawtooth', gain: 0.08, slideTo: 140 });
    }
    this.noise(0.09, { gain: 0.2, freq: 1800, filter: 'highpass', delay: 0.02 });
  }

  spinSelect(): void {
    this.tone(880, 0.05, { type: 'triangle', gain: 0.08, slideTo: 1180 });
  }

  callSet(): void {
    this.tone(988, 0.07, { type: 'square', gain: 0.06 });
    this.tone(1318, 0.09, { type: 'square', gain: 0.06, delay: 0.06 });
  }

  zoneRefund(): void {
    this.tone(1046, 0.08, { type: 'sine', gain: 0.1, slideTo: 1568 });
  }

  echoSpawn(): void {
    this.tone(660, 0.14, { type: 'triangle', gain: 0.1, slideTo: 1320 });
    this.tone(440, 0.2, { type: 'sine', gain: 0.07, delay: 0.05, slideTo: 880 });
  }

  steal(): void {
    this.tone(1400, 0.08, { type: 'square', gain: 0.06, slideTo: 700 });
    this.tone(700, 0.12, { type: 'square', gain: 0.05, delay: 0.08, slideTo: 350 });
  }

  blocker(): void {
    this.tone(70, 0.16, { type: 'sine', gain: 0.3 });
    this.noise(0.06, { gain: 0.18, freq: 400, filter: 'lowpass' });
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
