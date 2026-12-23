/**
 * Off until asked for. Everything is made from noise and decaying sines:
 * the wheel's hum, wet clay under a hand, the burners, and glaze that rings as it cools.
 */
export class Sound {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private burner: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private clay: { gain: GainNode; filter: BiquadFilterNode } | null = null;
  private wheel: { gain: GainNode; osc: OscillatorNode } | null = null;
  private noise: AudioBuffer | null = null;
  private nextPing = 0;
  on = false;

  async toggle(): Promise<boolean> {
    this.on = !this.on;
    if (this.on && !this.ctx) this.build();
    if (this.on) await this.ctx?.resume();
    if (this.ctx && this.master)
      this.master.gain.setTargetAtTime(this.on ? 0.55 : 0, this.ctx.currentTime, 0.12);
    return this.on;
  }

  private build(): void {
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    this.noise = noise;
    const d = noise.getChannelData(0);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      low = low * 0.96 + (Math.random() * 2 - 1) * 0.04;
      d[i] = low * 4 + (Math.random() * 2 - 1) * 0.12;
    }
    const voice = (type: BiquadFilterType, hz: number, q: number) => {
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source
        .connect(filter)
        .connect(gain)
        .connect(this.master as GainNode);
      source.start();
      return { gain, filter };
    };
    this.burner = voice('lowpass', 180, 0.7);
    this.clay = voice('bandpass', 900, 0.8);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = 46;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    osc.connect(gain).connect(this.master);
    osc.start();
    this.wheel = { gain, osc };
  }

  update(o: { heat: number; spin: number; touch: number; ringing: number }): void {
    const ctx = this.ctx;
    if (!ctx || !this.on) return;
    const t = ctx.currentTime;
    this.burner?.gain.gain.setTargetAtTime(
      Math.min(1, Math.max(0, (o.heat - 60) / 900)) * 0.5,
      t,
      0.3,
    );
    this.burner?.filter.frequency.setTargetAtTime(140 + o.heat * 0.28, t, 0.3);
    this.clay?.gain.gain.setTargetAtTime(o.touch * 0.3, t, 0.05);
    this.clay?.filter.frequency.setTargetAtTime(600 + o.spin * 120, t, 0.05);
    this.wheel?.gain.gain.setTargetAtTime(Math.min(0.1, o.spin * 0.014), t, 0.2);
    this.wheel?.osc.frequency.setTargetAtTime(30 + o.spin * 5, t, 0.2);
    if (o.ringing > 0 && t > this.nextPing) {
      this.ping(0.5 + Math.random() * 0.5);
      this.nextPing = t + 0.25 + Math.random() ** 2 * 2.6;
    }
  }

  private lastKnock = 0;
  /** A firebrick leaves its place: a short scrape, then a dull knock without any ring to it. */
  knock(): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.noise || !this.on) return;
    const t = ctx.currentTime;
    if (t - this.lastKnock < 0.055) return;
    this.lastKnock = t;
    const envelope = (peak: number, at: number, length: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(peak, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + length);
      g.connect(this.master as GainNode);
      return g;
    };
    const scrape = ctx.createBufferSource();
    scrape.buffer = this.noise;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1500 + Math.random() * 900;
    band.Q.value = 0.9;
    scrape.connect(band).connect(envelope(0.16, t, 0.09 + Math.random() * 0.05));
    scrape.start(t, Math.random() * 1.6, 0.2);
    const body = ctx.createOscillator();
    body.frequency.setValueAtTime(230 + Math.random() * 60, t + 0.07);
    body.frequency.exponentialRampToValueAtTime(120, t + 0.14);
    body.connect(envelope(0.2, t + 0.07, 0.11));
    body.start(t + 0.07);
    body.stop(t + 0.22);
  }

  /** One hairline crack in the glaze: a tiny bell, two partials that do not agree. */
  ping(power: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || !this.on) return;
    const f = 2600 + Math.random() * 3800;
    for (const [k, a] of [
      [1, 1],
      [2.32, 0.4],
      [3.9, 0.15],
    ] as const) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f * k;
      g.gain.setValueAtTime(0.07 * a * power, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5 / k + 0.12);
      o.connect(g).connect(this.master);
      o.start();
      o.stop(ctx.currentTime + 0.8);
    }
  }

  sleep(): void {
    void this.ctx?.suspend();
  }
  wake(): void {
    if (this.on) void this.ctx?.resume();
  }
}
