// Renders every sound of the site off line, writes it as WAV and says how loud and how bright it is.
// Needs the dev server: npm run dev, then node scripts/sound.mjs [folder]
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';

const out = process.argv[2] ?? 'sound';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium' });
const page = await browser.newPage();
await page.goto(`${process.env.SITE ?? 'http://127.0.0.1:5103/'}icon.svg`);
const takes = await page.evaluate(async () => {
  const { Sound, Desk } = await import('/src/audio/sound.ts');
  const cold = { heat: 20, gas: 0, spin: 0, touch: 0, ringing: 0 };
  const plan = {
    wheel: [3, (_, d) => d.place({ ...cold, spin: 6.6 })],
    clay: [3, (_, d) => d.place({ ...cold, spin: 6.6, touch: 1 })],
    'low-fire': [3, (_, d) => d.place({ ...cold, heat: 300, gas: 1 })],
    'white-heat': [3, (_, d) => d.place({ ...cold, heat: 1285, gas: 1 })],
    opened: [
      4,
      (s, d) => {
        d.place(cold);
        for (let i = 0; i < 16; i++)
          d.ring(
            [
              [1, 1, 0.62],
              [2.32, 0.4, 0.34],
              [3.9, 0.15, 0.2],
            ],
            2600 + Math.random() * 3800,
            0.1,
            (i / 16) ** 1.6 * 3.2,
          );
      },
    ],
    'brick-out': [1, (s) => s.knock()],
    'menu-open': [1.6, (s) => s.door(true)],
    'menu-close': [1, (s) => s.door(false)],
    language: [1.2, (s) => s.sponge()],
    button: [0.6, (s) => s.tile()],
    reserved: [2.4, (s) => s.whole()],
    'not-yet': [0.8, (s) => s.dull()],
    'far-away': [1.4, (s) => s.gust()],
    // Everything at once has to stay under the limiter too.
    pile: [
      2,
      (s, d) => {
        d.place({ heat: 1285, gas: 1, spin: 7, touch: 1, ringing: 1 });
        s.whole();
        s.door(true);
        s.knock();
        s.gust();
      },
    ],
  };
  const result = [];
  for (const [name, [seconds, play]] of Object.entries(plan)) {
    const ctx = new globalThis.OfflineAudioContext(2, 44100 * seconds, 44100);
    const desk = new Desk(ctx);
    desk.in.gain.value = 1;
    const s = new Sound();
    // The same instrument on a clock that runs faster than time.
    Object.defineProperty(s, 'live', { value: desk });
    Object.defineProperty(s, 'ctx', { value: { currentTime: 1 } });
    play(s, desk);
    const b = await ctx.startRendering();
    const l = b.getChannelData(0);
    const r = b.getChannelData(1);
    let peak = 0;
    let sum = 0;
    let jump = 0;
    let bad = 0;
    for (let i = 0; i < l.length; i++) {
      const v = Math.max(Math.abs(l[i]), Math.abs(r[i]));
      if (!Number.isFinite(v)) bad++;
      peak = Math.max(peak, v);
      sum += l[i] * l[i];
      if (i) jump = Math.max(jump, Math.abs(l[i] - l[i - 1]));
    }
    // Share of the energy in three bands, by three one-pole filters: enough to hear a hiss on paper.
    const band = [0, 0, 0];
    let a = 0;
    let c = 0;
    for (const x of l) {
      a += (x - a) * 0.0347;
      c += (x - c) * 0.348;
      band[0] += a * a;
      band[1] += (c - a) ** 2;
      band[2] += (x - c) ** 2;
    }
    const all = band[0] + band[1] + band[2] || 1;
    const pcm = new Int16Array(l.length * 2);
    for (let i = 0; i < l.length; i++) {
      pcm[i * 2] = l[i] * 32767;
      pcm[i * 2 + 1] = r[i] * 32767;
    }
    let text = '';
    const bytes = new Uint8Array(pcm.buffer);
    for (let i = 0; i < bytes.length; i += 8192)
      text += String.fromCharCode(...bytes.subarray(i, i + 8192));
    result.push({
      name,
      peak: 20 * Math.log10(peak || 1e-9),
      rms: 10 * Math.log10(sum / l.length || 1e-12),
      jump,
      ends: [Math.abs(l[0]), Math.abs(l[l.length - 1])],
      bad,
      band: band.map((v) => Math.round((v / all) * 100)),
      data: globalThis.btoa(text),
    });
  }
  return result;
});
for (const t of takes) {
  const data = Buffer.from(t.data, 'base64');
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + data.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(2, 22);
  head.writeUInt32LE(44100, 24);
  head.writeUInt32LE(176400, 28);
  head.writeUInt16LE(4, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(data.length, 40);
  writeFileSync(`${out}/${t.name}.wav`, Buffer.concat([head, data]));
  console.log(
    `${t.name.padEnd(11)} peak ${t.peak.toFixed(1)} dB  mean ${t.rms.toFixed(1)} dB  low/mid/high ${t.band.join('/')} %  largest step ${t.jump.toFixed(3)}  broken ${t.bad}`,
  );
}
await browser.close();
