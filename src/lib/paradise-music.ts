// Reused from the owner's portfolio site (Myweb components/sections/evolution/paradise-music.ts), unchanged below.
// An AI-generated soundtrack in the style of Fauré's "In Paradisum" (Requiem, 1890; Fauré's works are in
// the public domain): composed live in the browser with the Web Audio API, so there is no recording and no
// licence. A continuous, gently flowing organ/harp arpeggio in D major, a soft pedal bass, a quiet choir
// pad and a floating soprano-like melody with a light vibrato, through a soft echo. Original music in that
// style, not a copy of any recording. It loops seamlessly.

export const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** One bar: the chord (bass + arpeggio tones, MIDI) and the melody note held over it (0 = rest). */
export interface Bar {
  bass: number;
  chord: readonly number[];
  melody: number;
}

/** 16 bars in D major with Fauré-like gentle turns (D, G/D, A/C#, Bm, F#m, G, Em, A7, D…). */
export const BARS: readonly Bar[] = [
  { bass: 38, chord: [62, 66, 69, 74], melody: 81 },
  { bass: 38, chord: [62, 67, 71, 74], melody: 0 },
  { bass: 37, chord: [61, 64, 69, 73], melody: 78 },
  { bass: 35, chord: [62, 66, 71, 74], melody: 79 },
  { bass: 42, chord: [61, 66, 69, 73], melody: 81 },
  { bass: 43, chord: [62, 67, 71, 74], melody: 83 },
  { bass: 40, chord: [64, 67, 71, 76], melody: 81 },
  { bass: 45, chord: [61, 64, 67, 73], melody: 76 },
  { bass: 38, chord: [62, 66, 69, 74], melody: 78 },
  { bass: 40, chord: [64, 67, 71, 76], melody: 79 },
  { bass: 35, chord: [62, 67, 71, 74], melody: 83 },
  { bass: 43, chord: [62, 67, 71, 74], melody: 81 },
  { bass: 45, chord: [64, 69, 73, 76], melody: 85 },
  { bass: 47, chord: [62, 66, 71, 74], melody: 86 },
  { bass: 45, chord: [61, 64, 67, 73], melody: 81 },
  { bass: 38, chord: [62, 66, 69, 74], melody: 78 },
];
/** The arpeggio: chord-tone indexes per sixteenth note (up and down two octaves, like the organ part). */
export const FIGURE: readonly number[] = [0, 1, 2, 3, 4, 3, 2, 1, 0, 1, 2, 3, 4, 3, 2, 1];
const STEP = 0.19; // seconds per sixteenth (a calm, flowing tempo)
const BAR_S = STEP * FIGURE.length;
const VOLUME = 0.5;

export class ParadiseMusic {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private echo: GainNode | null = null;
  private timer = 0;
  private nextBarAt = 0;
  private bar = 0;
  private volume = 0.6;
  on = false;

  constructor(volume = 0.6) {
    this.volume = volume;
  }

  private build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // A soft echo and a darker tail: a sense of a large, calm space.
    const echo = ctx.createGain();
    echo.gain.value = 0.3;
    const d1 = ctx.createDelay(2);
    d1.delayTime.value = 0.57;
    const fb = ctx.createGain();
    fb.gain.value = 0.42;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 2600;
    echo.connect(d1);
    d1.connect(tone);
    tone.connect(fb);
    fb.connect(d1);
    tone.connect(master);
    const bus = ctx.createGain();
    const warm = ctx.createBiquadFilter();
    warm.type = "lowpass";
    warm.frequency.value = 4200;
    bus.connect(warm);
    warm.connect(master);
    warm.connect(echo);
    this.ctx = ctx;
    this.master = master;
    this.bus = bus;
    this.echo = echo;
    return true;
  }

  async enable() {
    if (!this.ctx && !this.build()) return;
    const ctx = this.ctx!;
    await ctx.resume().catch(() => {});
    this.on = true;
    const now = ctx.currentTime;
    this.master!.gain.cancelScheduledValues(now);
    this.master!.gain.setValueAtTime(this.master!.gain.value, now);
    this.master!.gain.linearRampToValueAtTime(VOLUME * this.volume, now + 2);
    this.nextBarAt = Math.max(this.nextBarAt, now + 0.05);
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.schedule(), 200);
    this.schedule();
  }

  disable() {
    this.on = false;
    window.clearInterval(this.timer);
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    const now = ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(0, now + 0.6);
    window.setTimeout(() => {
      if (!this.on) ctx.suspend().catch(() => {});
    }, 700);
  }

  /** True once the audio really runs (browsers keep it suspended until the visitor interacts). */
  playing() {
    return this.on && this.ctx?.state === "running";
  }

  /** Change the volume (0–1) smoothly while playing. */
  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (!this.on || !this.ctx || !this.master) return;
    const now = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(now);
    this.master.gain.setValueAtTime(this.master.gain.value, now);
    this.master.gain.linearRampToValueAtTime(VOLUME * this.volume, now + 0.15);
  }

  setPaused(paused: boolean) {
    if (!this.on || !this.ctx) return;
    if (paused && this.ctx.state === "running") this.ctx.suspend().catch(() => {});
    if (!paused && this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  dispose() {
    window.clearInterval(this.timer);
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.on || ctx.state !== "running") return;
    while (this.nextBarAt < ctx.currentTime + 1.2) {
      this.playBar(BARS[this.bar % BARS.length], this.nextBarAt);
      this.bar++;
      this.nextBarAt += BAR_S;
    }
  }

  private playBar(b: Bar, at: number) {
    // The flowing arpeggio (organ/harp): chord tones plus the top octave.
    const tones = [...b.chord, b.chord[0] + 12];
    FIGURE.forEach((idx, k) => this.pluck(tones[idx], at + k * STEP, k % 4 === 0 ? 0.075 : 0.055));
    // Pedal bass, held for the bar.
    this.hold(b.bass, at, BAR_S + 0.4, 0.085, "sine", 0);
    // A quiet choir pad on the chord.
    for (const m of b.chord.slice(0, 3)) this.hold(m, at, BAR_S + 0.8, 0.012, "sawtooth", 0.25);
    // The soprano melody, floating above with a light vibrato.
    if (b.melody) this.voice(b.melody, at + STEP * 0.5, BAR_S * 0.95);
  }

  private pluck(m: number, at: number, level: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "triangle";
    o.frequency.value = midiHz(m);
    const o2 = ctx.createOscillator();
    o2.type = "sine";
    o2.frequency.value = midiHz(m) * 2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
    const g2 = ctx.createGain();
    g2.gain.value = 0.18;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(this.bus!);
    o.start(at);
    o2.start(at);
    o.stop(at + 1.5);
    o2.stop(at + 1.5);
  }

  private hold(m: number, at: number, dur: number, level: number, type: OscillatorType, fade: number) {
    const ctx = this.ctx!;
    for (const detune of type === "sawtooth" ? [-6, 6] : [0]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = midiHz(m);
      o.detune.value = detune;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = type === "sawtooth" ? 1100 : 600;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(level, at + 0.6 + fade);
      g.gain.setValueAtTime(level, at + dur - 0.8);
      g.gain.linearRampToValueAtTime(0, at + dur);
      o.connect(f);
      f.connect(g);
      g.connect(this.bus!);
      o.start(at);
      o.stop(at + dur + 0.05);
    }
  }

  private voice(m: number, at: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midiHz(m);
    const o2 = ctx.createOscillator(); // a little breath and body
    o2.type = "triangle";
    o2.frequency.value = midiHz(m);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vibAmt = ctx.createGain();
    vibAmt.gain.value = midiHz(m) * 0.004;
    vib.connect(vibAmt);
    vibAmt.connect(o.frequency);
    vibAmt.connect(o2.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(0.055, at + 0.45);
    g.gain.setValueAtTime(0.055, at + dur - 0.6);
    g.gain.linearRampToValueAtTime(0, at + dur);
    const g2 = ctx.createGain();
    g2.gain.value = 0.35;
    o.connect(g);
    o2.connect(g2);
    g2.connect(g);
    g.connect(this.bus!);
    g.connect(this.echo!);
    for (const node of [o, o2, vib]) {
      node.start(at);
      node.stop(at + dur + 0.05);
    }
  }
}
