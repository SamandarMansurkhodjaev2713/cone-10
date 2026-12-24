/**
 * Off until asked for, and remembered. Nothing here is a recording: everything is noise through
 * filters and struck bodies that ring out. Two layers: a place (the wheel, the gas, a cooling kiln)
 * that follows the page, and short answers to a hand.
 */

const KEY = 'cone10.sound';
/** No two strokes alike: a value scattered by a share of itself. */
const about = (v: number, share = 0.08) => v * (1 + (Math.random() * 2 - 1) * share);

/** One partial of a struck body: pitch, loudness, seconds to die. */
type Mode = readonly [number, number, number];
/** A fired pot struck with a knuckle. The partials of a bowl are not harmonics. */
const POT: Mode[] = [
  [611, 1, 1.5],
  [1487, 0.55, 0.9],
  [2683, 0.32, 0.5],
  [4102, 0.14, 0.28],
];
/** Two tiles touching: all edge and no body. */
const TILE: Mode[] = [
  [1930, 1, 0.07],
  [3110, 0.7, 0.05],
  [4870, 0.35, 0.03],
];
const CRACK: Mode[] = [
  [1, 1, 0.62],
  [2.32, 0.4, 0.34],
  [3.9, 0.15, 0.2],
];

export interface Place {
  heat: number;
  /** The gas is open: the roar belongs to it, not to the temperature. */
  gas: number;
  /** Turns of the wheel, rad/s. */
  spin: number;
  touch: number;
  /** 1 when the glaze has met cold air and crazes, dying down as it settles. */
  ringing: number;
}

interface Voice {
  gain: GainNode;
  filter: BiquadFilterNode;
}

/** The desk: everything meets in one limiter, 9 dB under full scale at the very loudest. */
export class Desk {
  readonly in: GainNode;
  private readonly white: AudioBuffer;
  private readonly brown: AudioBuffer;
  private readonly roar: Voice;
  private readonly draught: Voice;
  private readonly clay: Voice;
  private readonly wheel: Voice;
  private readonly room: Voice;
  private readonly turn: OscillatorNode;
  private readonly hum: OscillatorNode;
  private readonly humGain: GainNode;

  constructor(private readonly ctx: BaseAudioContext) {
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -16;
    limiter.knee.value = 4;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.16;
    const out = ctx.createGain();
    out.gain.value = 0.36;
    this.in = ctx.createGain();
    this.in.gain.value = 0;
    this.in.connect(limiter).connect(out).connect(ctx.destination);

    this.white = this.noise(2.7, false);
    this.brown = this.noise(5.3, true);
    this.roar = this.voice(this.brown, 'lowpass', 160, 0.8);
    this.draught = this.voice(this.brown, 'bandpass', 340, 0.9);
    this.clay = this.voice(this.white, 'bandpass', 900, 1.1);
    this.wheel = this.voice(this.brown, 'bandpass', 210, 0.7);
    this.room = this.voice(this.brown, 'lowpass', 240, 0.4);
    // Fire is never even: two slow waves that do not agree lean on its loudness.
    this.sway(this.roar.gain, 1.7, 0.1);
    this.sway(this.draught.gain, 4.3, 0.08);
    // The splash pan is a little out of true, so the wheel says every turn.
    this.turn = this.sway(this.wheel.gain, 0.4, 0.05);
    // Wet clay does not hiss, it sucks: its loudness flutters under the finger.
    this.sway(this.clay.gain, 11, 0.09);
    this.hum = ctx.createOscillator();
    this.hum.type = 'triangle';
    this.hum.frequency.value = 46;
    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    this.hum.connect(this.humGain).connect(this.in);
    this.hum.start();
  }

  /** Noise whose end runs into its beginning, so the loop has no seam to hear. */
  private noise(seconds: number, dark: boolean): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const n = Math.floor(seconds * rate);
    const lap = Math.floor(rate * 0.25);
    const raw = new Float32Array(n + lap);
    let low = 0;
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1;
      low = low * 0.985 + w * 0.06;
      raw[i] = dark ? low * 1.9 : w * 0.7;
    }
    const buffer = this.ctx.createBuffer(1, n, rate);
    const d = buffer.getChannelData(0);
    for (let i = 0; i < n; i++) {
      const k = i < lap ? i / lap : 1;
      d[i] = (raw[i] ?? 0) * Math.sqrt(k) + (i < lap ? (raw[n + i] ?? 0) * Math.sqrt(1 - k) : 0);
    }
    return buffer;
  }

  private voice(buffer: AudioBuffer, type: BiquadFilterType, hz: number, q: number): Voice {
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = this.ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = hz;
    filter.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(this.in);
    source.start(0, Math.random() * buffer.duration);
    return { gain, filter };
  }

  /** A slow wave on top of a gain: it scales with it because it goes through a second stage. */
  private sway(gain: GainNode, hz: number, deep: number): OscillatorNode {
    const stage = this.ctx.createGain();
    stage.gain.value = 1;
    gain.disconnect();
    gain.connect(stage).connect(this.in);
    const wave = this.ctx.createOscillator();
    wave.frequency.value = hz;
    const depth = this.ctx.createGain();
    depth.gain.value = deep * 4;
    wave.connect(depth).connect(stage.gain);
    wave.start();
    return wave;
  }

  place(o: Place): void {
    const t = this.ctx.currentTime;
    const hot = Math.min(1, Math.max(0, (o.heat - 40) / 1240));
    const to = (p: AudioParam, v: number, tau: number) => p.setTargetAtTime(v, t, tau);
    // A low flame flutters; by the cones the whole chamber is one breath.
    to(this.roar.gain.gain, o.gas * (0.1 + 0.75 * hot ** 0.7) + (1 - o.gas) * hot * 0.05, 0.35);
    to(this.roar.filter.frequency, 110 + 330 * hot, 0.35);
    to(this.draught.gain.gain, o.gas * (0.06 + 0.32 * hot * hot), 0.35);
    to(this.draught.filter.frequency, 260 + 420 * hot, 0.35);
    to(this.clay.gain.gain, o.touch * 0.24, 0.04);
    to(this.clay.filter.frequency, 520 + o.spin * 95, 0.08);
    to(this.wheel.gain.gain, Math.min(0.34, o.spin * 0.05), 0.25);
    to(this.wheel.filter.frequency, 150 + o.spin * 26, 0.25);
    to(this.turn.frequency, Math.max(0.2, o.spin / (Math.PI * 2)), 0.25);
    to(this.humGain.gain, Math.min(0.09, o.spin * 0.013), 0.25);
    to(this.hum.frequency, 31 + o.spin * 4.6, 0.25);
    // A cold workshop is not silent either.
    to(this.room.gain.gain, 0.09 * (1 - hot), 0.6);
  }

  /** A body that has been struck once. */
  ring(parts: readonly Mode[], pitch: number, power: number, at = 0, side = 0): void {
    const t = this.ctx.currentTime + at;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = side;
    pan.connect(this.in);
    for (const [f, a, long] of parts) {
      const o = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      o.frequency.value = about(f * pitch, 0.012);
      const peak = a * power;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.0015);
      g.gain.exponentialRampToValueAtTime(peak * 0.001, t + 0.0015 + long);
      g.gain.linearRampToValueAtTime(0, t + 0.012 + long);
      o.connect(g).connect(pan);
      o.start(t);
      o.stop(t + 0.03 + long);
    }
  }

  /** A stroke of something rough: noise through one band that slides from `from` to `to`. */
  rub(
    from: number,
    to: number,
    q: number,
    power: number,
    long: number,
    at = 0,
    rise = 0.25,
    dark = false,
  ): void {
    const t = this.ctx.currentTime + at;
    const buffer = dark ? this.brown : this.white;
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const band = this.ctx.createBiquadFilter();
    band.type = dark ? 'lowpass' : 'bandpass';
    band.Q.value = q;
    band.frequency.setValueAtTime(about(from), t);
    band.frequency.exponentialRampToValueAtTime(about(to), t + long);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(power, t + long * rise);
    g.gain.setTargetAtTime(0, t + long * rise, (long * (1 - rise)) / 4);
    source.connect(band).connect(g).connect(this.in);
    source.start(t, Math.random() * (buffer.duration - 0.1));
    source.stop(t + long * 1.6);
  }

  /** Something heavy put down on brick: a short drop in pitch and no ring. */
  thud(hz: number, power: number, at = 0): void {
    const t = this.ctx.currentTime + at;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const f = about(hz);
    o.frequency.setValueAtTime(f * 1.9, t);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.05);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(power, t + 0.004);
    g.gain.setTargetAtTime(0, t + 0.004, 0.035);
    o.connect(g).connect(this.in);
    o.start(t);
    o.stop(t + 0.4);
  }
}

export class Sound {
  private ctx: AudioContext | null = null;
  private desk: Desk | null = null;
  private nextPing = 0;
  private nextDrop = 0;
  private lastKnock = 0;
  private lastPlace = 0;
  private scene: Place | null = null;
  on = false;

  constructor() {
    try {
      this.on = localStorage.getItem(KEY) === '1';
    } catch {
      // Without storage it is simply off on every visit.
    }
    if (!this.on) return;
    // A remembered choice still needs a hand on the page before a browser lets it be heard.
    const wake = () => {
      for (const k of ['pointerdown', 'keydown'] as const) removeEventListener(k, wake, true);
      if (this.on) void this.start();
    };
    for (const k of ['pointerdown', 'keydown'] as const) addEventListener(k, wake, true);
  }

  private making: Promise<void> | null = null;
  private async start(): Promise<void> {
    // The browser wants to be asked while the finger is still on the page; the desk itself is a tenth
    // of a second of sums, and what was pressed has to be seen pressed before that.
    this.ctx ??= new AudioContext({ latencyHint: 'interactive' });
    const { ctx } = this;
    const running = ctx.resume();
    this.making ??= new Promise((done) => {
      const make = () => {
        this.desk = new Desk(ctx);
        done();
      };
      if (document.hidden) make();
      else requestAnimationFrame(() => setTimeout(make));
    });
    await Promise.all([running, this.making]);
    this.fade(this.on ? 1 : 0, 0.12);
  }
  private fade(v: number, tau: number): void {
    if (this.ctx) this.desk?.in.gain.setTargetAtTime(v, this.ctx.currentTime, tau);
  }

  async toggle(): Promise<boolean> {
    this.on = !this.on;
    try {
      localStorage.setItem(KEY, this.on ? '1' : '0');
    } catch {
      // Then the choice lives as long as the page does.
    }
    if (this.on) await this.start();
    else this.fade(0, 0.08);
    return this.on;
  }

  /** Resolves when it can be heard, whatever it was before. */
  async ask(): Promise<void> {
    if (this.on) await this.start();
    else await this.toggle();
  }

  private get live(): Desk | null {
    return this.on && this.ctx?.state === 'running' ? this.desk : null;
  }

  /** A page without a kiln of its own: one place, kept as it is for as long as the page is open. */
  settle(o: Partial<Place>): void {
    this.scene = { heat: 20, gas: 0, spin: 0, touch: 0, ringing: 0, ...o };
    setInterval(() => this.scene && this.update(this.scene), 300);
  }

  update(o: Place): void {
    const d = this.live;
    if (!d || !this.ctx) return;
    const t = this.ctx.currentTime;
    // Every change glides anyway: twenty orders a second are plenty for the desk.
    if (t - this.lastPlace > 0.045) {
      this.lastPlace = t;
      d.place(o);
    }
    if (o.ringing > 0 && t > this.nextPing) {
      this.ping(0.35 + Math.random() * 0.65);
      // Thick and fast when the cold air comes in, then one here and there.
      this.nextPing = t + 0.07 + (Math.random() ** 2 * 2.4) / (0.15 + o.ringing);
    }
    if (o.spin > 1 && t > this.nextDrop) {
      // Water runs off the wheel head into the pan.
      if (this.nextDrop)
        d.ring([[about(980, 0.25), 1, 0.05]], 1, 0.05, 0, Math.random() * 0.8 - 0.4);
      this.nextDrop = t + 1.2 + Math.random() * 4;
    }
  }

  /** One hairline crack in the glaze: a tiny bell whose partials do not agree. */
  ping(power: number): void {
    this.live?.ring(CRACK, 2600 + Math.random() * 3800, 0.1 * power, 0, Math.random() * 1.4 - 0.7);
  }
  /** A firebrick leaves its place: a short scrape, then a dull knock without any ring to it. */
  knock(): void {
    const d = this.live;
    if (!d || !this.ctx || this.ctx.currentTime - this.lastKnock < 0.055) return;
    this.lastKnock = this.ctx.currentTime;
    d.rub(1700, 1100, 0.9, 0.2, about(0.09, 0.3));
    d.thud(118, 0.42, 0.07);
    d.ring(TILE, about(0.42, 0.2), 0.05, 0.07);
  }
  /** The hole in the kiln door: the brick grates out and the fire can be heard, or it goes home. */
  door(open: boolean): void {
    const d = this.live;
    if (!d) return;
    if (open) {
      d.rub(700, 1500, 1.4, 0.34, 0.3, 0.1, 0.5);
      d.thud(74, 0.5, 0.42);
      d.rub(140, 620, 0.7, 0.8, 0.7, 0.2, 0.55, true);
    } else {
      d.rub(1400, 600, 1.4, 0.3, 0.24, 0.02, 0.7);
      d.thud(88, 0.7, 0.27);
    }
  }
  /** Two wet strokes and a needle. */
  sponge(): void {
    const d = this.live;
    if (!d) return;
    d.rub(420, 1300, 0.9, 0.34, 0.17, 0, 0.4);
    d.rub(1150, 480, 0.9, 0.3, 0.17, 0.17, 0.4);
    for (let i = 0; i < 6; i++) d.rub(4200, 6100, 3, 0.09, 0.05, 0.36 + i * 0.055, 0.3);
  }
  /** The main button is a tile: a thumb puts it down on the bench. */
  tile(): void {
    const d = this.live;
    d?.ring(TILE, about(1, 0.05), 0.16);
    d?.thud(150, 0.16);
  }
  /** The place is yours: a knuckle on a finished pot, and it answers whole. */
  whole(pitch = 0): void {
    this.live?.ring(POT, about(pitch || 1, 0.02), 0.3);
    if (!pitch) this.live?.ring(POT, about(1.335, 0.01), 0.16, 0.19);
  }
  /** A pot with a crack does not ring. */
  dull(): void {
    const d = this.live;
    if (!d) return;
    d.ring(
      POT.map(([f, a]) => [f * 0.86, a, 0.06] as const),
      1,
      0.32,
    );
    for (let i = 0; i < 4; i++) d.ring(CRACK, about(4600, 0.3), 0.04, 0.09 + i * about(0.045, 0.5));
  }
  /** Hot air on its way past: the page is suddenly somewhere else. */
  gust(): void {
    this.live?.rub(170, 1500, 0.6, 0.9, 0.62, 0, 0.45, true);
  }

  sleep(): void {
    this.fade(0, 0.04);
    const c = this.ctx;
    setTimeout(() => document.hidden && void c?.suspend(), 220);
  }
  wake(): void {
    if (this.on && this.ctx) void this.start();
  }
}
