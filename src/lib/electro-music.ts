// An electronic soundtrack composed live in the browser (Web Audio API): no recording, no licence.
// Built on the engine of Myweb's generated soundtrack (components/sections/evolution/paradise-music.ts:
// master gain + echo bus + look-ahead bar scheduler), re-voiced as a calm electronic piece:
// a soft four-on-the-floor kick, a filtered pulse bass, a glassy arpeggio, a wide pad and a light hi-hat.
// It loops seamlessly. Off until the visitor turns it on.

const midiHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
/** 8 bars in A minor (Am, F, C, G, Am, F, Dm, E): bass root + chord tones (MIDI). */
const BARS: readonly { bass: number; chord: readonly number[] }[] = [
  { bass: 33, chord: [57, 60, 64, 69] }, { bass: 29, chord: [57, 60, 65, 69] },
  { bass: 36, chord: [55, 60, 64, 67] }, { bass: 31, chord: [55, 59, 62, 67] },
  { bass: 33, chord: [57, 60, 64, 69] }, { bass: 29, chord: [57, 60, 65, 69] },
  { bass: 26, chord: [57, 62, 65, 69] }, { bass: 28, chord: [56, 59, 64, 68] },
];
const ARP = [0, 2, 1, 3, 2, 4, 3, 1, 0, 2, 1, 3, 2, 4, 3, 2];
const STEP = 60 / 118 / 4; // sixteenth at 118 bpm
const BAR_S = STEP * 16;

export class ElectroMusic {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private bus: GainNode | null = null;
  private echo: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private timer = 0;
  private nextBarAt = 0;
  private bar = 0;
  on = false;

  private build() {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    const echo = ctx.createGain();
    echo.gain.value = 0.28;
    const d = ctx.createDelay(2);
    d.delayTime.value = STEP * 3; // dotted-eighth echo
    const fb = ctx.createGain();
    fb.gain.value = 0.38;
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 3000;
    echo.connect(d); d.connect(tone); tone.connect(fb); fb.connect(d); tone.connect(master);
    const bus = ctx.createGain();
    bus.connect(master);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 0.2, ctx.sampleRate);
    const ch = noise.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    Object.assign(this, { ctx, master, bus, echo, noise });
    return true;
  }

  async enable(volume = 0.5) {
    if (!this.ctx && !this.build()) return;
    const ctx = this.ctx!;
    await ctx.resume().catch(() => {});
    this.on = true;
    const now = ctx.currentTime;
    this.master!.gain.cancelScheduledValues(now);
    this.master!.gain.setValueAtTime(this.master!.gain.value, now);
    this.master!.gain.linearRampToValueAtTime(0.5 * volume, now + 2);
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
    window.setTimeout(() => { if (!this.on) ctx.suspend().catch(() => {}); }, 700);
  }

  /** A soft rising chime when an action ripples through the worlds (only while music is on). */
  ripple() {
    const ctx = this.ctx;
    if (!ctx || !this.on) return;
    const t = ctx.currentTime + 0.02;
    [69, 76, 81, 88].forEach((m, i) => this.tone(m, t + i * 0.09, 0.9, 0.05, "sine", true));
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
      this.playBar(this.bar, this.nextBarAt);
      this.bar++;
      this.nextBarAt += BAR_S;
    }
  }

  private playBar(n: number, at: number) {
    const b = BARS[n % BARS.length];
    const intro = n < 4; // the beat comes in after 4 bars
    for (let k = 0; k < 16; k++) {
      const t = at + k * STEP;
      if (!intro && k % 4 === 0) this.kick(t);
      if (!intro && k % 4 === 2) this.hat(t, 0.05);
      if (k % 2 === 0) this.bass(b.bass + (k % 8 === 6 ? 12 : 0), t);
      const tones = [...b.chord, b.chord[0] + 12];
      this.tone(tones[ARP[k]] + 12, t, STEP * 1.6, k % 4 === 0 ? 0.035 : 0.022, "square", true);
    }
    for (const m of b.chord) this.pad(m, at, BAR_S + 0.3);
  }

  private kick(t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.18);
    g.gain.setValueAtTime(0.32, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g); g.connect(this.bus!);
    o.start(t); o.stop(t + 0.4);
  }

  private hat(t: number, level: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(f); f.connect(g); g.connect(this.bus!);
    s.start(t); s.stop(t + 0.08);
  }

  private bass(m: number, t: number) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = midiHz(m);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 6;
    f.frequency.setValueAtTime(900, t);
    f.frequency.exponentialRampToValueAtTime(160, t + STEP * 1.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.9);
    o.connect(f); f.connect(g); g.connect(this.bus!);
    o.start(t); o.stop(t + STEP * 2);
  }

  private tone(m: number, t: number, dur: number, level: number, type: OscillatorType, wet: boolean) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = midiHz(m);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 2400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.bus!);
    if (wet) g.connect(this.echo!);
    o.start(t); o.stop(t + dur + 0.05);
  }

  private pad(m: number, t: number, dur: number) {
    const ctx = this.ctx!;
    for (const detune of [-8, 8]) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = midiHz(m);
      o.detune.value = detune;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = 900;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.008, t + 0.8);
      g.gain.setValueAtTime(0.008, t + dur - 0.6);
      g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(f); f.connect(g); g.connect(this.bus!);
      o.start(t); o.stop(t + dur + 0.05);
    }
  }
}
