// "Space chill": a relaxing ambient track composed live in the browser (Web Audio API), no recording, no licence.
// Same engine shape as Myweb's generated soundtrack (master gain + long echo + look-ahead scheduler):
// slow, wide major-seventh pads that drift through a filter, a deep sine drone, and sparse "star" notes
// from a pentatonic scale ringing into a long, dark echo. About 60 bpm; loops seamlessly.

const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** 4 chords, 8 s each: Fmaj9, Em7, Dm9, Cmaj7 (drone root + pad tones). */
const CHORDS: readonly { root: number; pad: readonly number[] }[] = [
  { root: 29, pad: [53, 57, 60, 64, 67] }, { root: 28, pad: [52, 55, 59, 62, 66] },
  { root: 26, pad: [50, 53, 57, 60, 64] }, { root: 24, pad: [48, 52, 55, 59, 64] },
];
const STARS = [72, 74, 76, 79, 81, 84, 86, 88];
const CHORD_S = 8;

export class SpaceMusic {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private echo: GainNode | null = null;
  private timer = 0;
  private nextAt = 0;
  private n = 0;
  on = false;

  private build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    // a long, dark echo: the sense of open space
    const echo = ctx.createGain();
    echo.gain.value = 0.45;
    const d = ctx.createDelay(3);
    d.delayTime.value = 0.86;
    const fb = ctx.createGain();
    fb.gain.value = 0.55;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 1800;
    echo.connect(d); d.connect(tone); tone.connect(fb); fb.connect(d); tone.connect(master);
    const bus = ctx.createGain();
    bus.connect(master);
    bus.connect(echo);
    Object.assign(this, { ctx, master, bus, echo });
    return true;
  }

  async enable(volume = 0.6) {
    if (!this.ctx && !this.build()) return;
    const ctx = this.ctx!;
    await ctx.resume().catch(() => {});
    this.on = true;
    const now = ctx.currentTime;
    this.master!.gain.cancelScheduledValues(now);
    this.master!.gain.setValueAtTime(this.master!.gain.value, now);
    this.master!.gain.linearRampToValueAtTime(0.55 * volume, now + 4);
    this.nextAt = Math.max(this.nextAt, now + 0.05);
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.schedule(), 300);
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
    this.master.gain.linearRampToValueAtTime(0, now + 1.2);
    window.setTimeout(() => { if (!this.on) ctx.suspend().catch(() => {}); }, 1300);
  }

  /** A soft high shimmer when an action ripples through the worlds. */
  ripple() {
    const ctx = this.ctx;
    if (!ctx || !this.on) return;
    const t = ctx.currentTime + 0.02;
    [84, 88, 91, 96].forEach((m, i) => this.star(m, t + i * 0.18, 0.05));
  }

  dispose() {
    window.clearInterval(this.timer);
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  private schedule() {
    const ctx = this.ctx;
    if (!ctx || !this.on || ctx.state !== "running") return;
    while (this.nextAt < ctx.currentTime + 2) {
      const c = CHORDS[this.n % CHORDS.length];
      this.drone(c.root, this.nextAt, CHORD_S + 1.5);
      c.pad.forEach((m, i) => this.pad(m, this.nextAt + i * 0.25, CHORD_S + 2));
      // 3-5 stars per chord at random moments
      const k = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < k; i++) this.star(STARS[Math.floor(Math.random() * STARS.length)], this.nextAt + 0.5 + Math.random() * (CHORD_S - 1), 0.03 + Math.random() * 0.025);
      this.n++;
      this.nextAt += CHORD_S;
    }
  }

  private pad(m: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 2;
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(1400, t + dur / 2); // slow drift: the pad "breathes"
    f.frequency.linearRampToValueAtTime(500, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.018, t + 2.5);
    g.gain.setValueAtTime(0.018, t + dur - 2.5);
    g.gain.linearRampToValueAtTime(0, t + dur);
    f.connect(g); g.connect(this.bus!);
    for (const [type, det] of [["triangle", -7], ["sawtooth", 7]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = midiHz(m);
      o.detune.value = det;
      o.connect(f);
      o.start(t); o.stop(t + dur + 0.1);
    }
  }

  private drone(m: number, t: number, dur: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midiHz(m);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.07, t + 3);
    g.gain.setValueAtTime(0.07, t + dur - 3);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(this.master!); // dry: keep the low end out of the echo
    o.start(t); o.stop(t + dur + 0.1);
  }

  private star(m: number, t: number, level: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sine";
    o.frequency.value = midiHz(m);
    const o2 = ctx.createOscillator(); // a faint bell partial
    o2.type = "sine";
    o2.frequency.value = midiHz(m) * 2.76;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.5);
    const g2 = ctx.createGain();
    g2.gain.value = 0.15;
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(this.bus!);
    o.start(t); o2.start(t); o.stop(t + 3.6); o2.stop(t + 3.6);
  }
}
