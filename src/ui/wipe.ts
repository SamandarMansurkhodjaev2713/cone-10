import sponge from '../assets/sponge.webp';
import needle from '../assets/needle.webp';
import { $, $$ } from './copy';
import { sound } from './sound';

const BLOCKS =
  'h1, h2, h3, p, li, dt, dd, legend, label, summary, figcaption, th, td, blockquote, .tag, .glazed, .line, .shelf-row';
const WIPE = 330;
const SCORE = 470;
interface Block {
  e: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Text on screen now, outermost blocks only: a paragraph is wiped whole, not its links one by one. */
function visible(from: ParentNode): Block[] {
  const all: Block[] = [];
  const taken = new Set<Element>();
  for (const e of $$(BLOCKS, from)) {
    if (e.parentElement && [...taken].some((x) => x.contains(e))) continue;
    const r = e.getBoundingClientRect();
    if (
      r.width < 4 ||
      r.height < 4 ||
      r.bottom < 0 ||
      r.top > innerHeight ||
      e.closest('.away, .aside:not(.on)')
    )
      continue;
    taken.add(e);
    all.push({ e, x: r.x, y: r.y, w: r.width, h: r.height });
    if (all.length > 60) break;
  }
  return all;
}

/** Pictures decoded before the click, so the first stroke does not wait for them. */
export function lay(): void {
  for (const src of [sponge, needle]) {
    const i = new Image();
    i.src = src;
    void i.decode().catch(() => undefined);
  }
  streaks();
}

/** Wet slip left by the sponge: long uneven streaks, thinner towards the end of the stroke. */
let smear: HTMLCanvasElement | null = null;
function streaks(): HTMLCanvasElement {
  if (smear) return smear;
  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 160;
  const g = c.getContext('2d');
  if (g)
    for (let i = 0; i < 210; i++) {
      const y = 6 + Math.random() * 148;
      const from = Math.random() ** 2 * 120;
      const to = 640 - Math.random() ** 2 * 260;
      const ink = g.createLinearGradient(from, 0, to, 0);
      const tone = Math.random() < 0.3 ? '247,234,217' : '122,101,80';
      const a = 0.05 + Math.random() * 0.13;
      ink.addColorStop(0, `rgba(${tone},0)`);
      ink.addColorStop(0.12, `rgba(${tone},${a})`);
      ink.addColorStop(0.7, `rgba(${tone},${a * 0.6})`);
      ink.addColorStop(1, `rgba(${tone},0)`);
      g.strokeStyle = ink;
      g.lineWidth = 0.6 + Math.random() ** 3 * 9;
      g.beginPath();
      g.moveTo(from, y);
      g.bezierCurveTo(200, y + Math.random() * 10 - 5, 420, y + Math.random() * 10 - 5, to, y);
      g.stroke();
    }
  return (smear = c);
}

const HIDDEN_RIGHT = 'inset(-12% 102% -24% -6%)';
const HIDDEN_LEFT = 'inset(-12% -6% -24% 102%)';
const SHOWN = 'inset(-12% -6% -24% -6%)';

/**
 * A sponge takes the words off the wet clay in two strokes, `change` puts the new ones in while
 * nothing can be read, and a needle scores them back from left to right. Where the new words do not
 * come the wall stays wet: another page is on its way instead.
 */
export async function wipe(change: () => Promise<boolean>): Promise<void> {
  const menu = $('.menu');
  if (menu && !menu.hidden) return flare(menu, change);
  const blocks = visible(document);
  if (!blocks.length) return void (await change());
  const text = blocks.filter((b) => b.y > 70);
  const area = text.length ? text : blocks;
  const x0 = Math.max(0, Math.min(...area.map((b) => b.x)));
  const x1 = Math.min(innerWidth, Math.max(...area.map((b) => b.x + b.w)));
  const y0 = Math.max(0, Math.min(...area.map((b) => b.y)));
  const y1 = Math.min(innerHeight, Math.max(...area.map((b) => b.y + b.h)));
  const half = (y1 - y0) / 2;
  const middle = y0 + half;
  const size = Math.min(Math.max(half * 0.95, 150), innerWidth * 0.62, 420);

  sound.sponge();
  const layer = document.createElement('div');
  layer.className = 'wiping';
  layer.setAttribute('aria-hidden', 'true');
  const tool = (src: string, width: number) => {
    const i = new Image();
    i.src = src;
    i.style.width = `${width}px`;
    layer.append(i);
    return i;
  };
  const stroke = (top: number, back: boolean) => {
    const c = document.createElement('canvas');
    const s = streaks();
    c.width = s.width;
    c.height = s.height;
    c.getContext('2d')?.drawImage(s, 0, 0);
    Object.assign(c.style, {
      left: `${x0}px`,
      top: `${top}px`,
      width: `${x1 - x0}px`,
      height: `${half}px`,
      transformOrigin: back ? '100% 50%' : '0 50%',
    });
    layer.append(c);
    const flip = back ? ' scaleX(-1)' : '';
    c.animate(
      [
        { transform: `scaleX(0)${flip}`, opacity: 1 },
        { transform: `scaleX(1)${flip}`, opacity: 1, offset: 0.3 },
        { transform: `scaleX(1)${flip}`, opacity: 0 },
      ],
      { duration: 620, delay: back ? WIPE / 2 : 0, fill: 'both' },
    );
  };
  // From below upwards: the headline goes last and is the first to be written again, so it is hardly ever gone.
  stroke(middle, false);
  stroke(y0, true);
  const pad = tool(sponge, size);
  const high = size * 0.72;
  const at = (x: number, y: number, turn: number) =>
    `translate(${x - size / 2}px, ${y - high / 2}px) rotate(${turn}deg)`;
  pad.animate(
    [
      {
        transform: at(x0 - size * 0.7, middle + half * 0.6, -24),
        easing: 'cubic-bezier(.4,.1,.6,.9)',
      },
      { transform: at(x1, middle + half * 0.45, 8), offset: 0.42, easing: 'ease-in-out' },
      {
        transform: at(x1 - 10, y0 + half * 0.5, 30),
        offset: 0.54,
        easing: 'cubic-bezier(.4,.1,.6,.9)',
      },
      // It leaves the frame: past the edge, or over the top when the words stood on the right.
      ...(x0 < size * 0.4
        ? [{ transform: at(x0 - size * 0.9, y0 + half * 0.1 - high * 0.4, -6) }]
        : [
            { transform: at(x0 + size * 0.1, y0 + half * 0.3, 4), offset: 0.8, easing: 'ease-in' },
            { transform: at(x0 - size * 0.5, -high, -20) },
          ]),
    ],
    { duration: WIPE + (x0 < size * 0.4 ? 60 : 150), fill: 'both' },
  );
  document.body.append(layer);

  const span = Math.max(1, x1 - x0);
  const clamp = (v: number) => Math.min(1, Math.max(0, v));
  const off = blocks.map((b) => {
    const back = b.y + b.h / 2 < middle;
    const from = clamp((b.x - x0) / span);
    const to = clamp((b.x + b.w - x0) / span);
    const start = (back ? 1 - to : from) * WIPE * 0.42 + (back ? WIPE * 0.5 : 0);
    return b.e.animate([{ clipPath: SHOWN }, { clipPath: back ? HIDDEN_RIGHT : HIDDEN_LEFT }], {
      duration: Math.max(60, (to - from) * WIPE * 0.42),
      delay: start,
      fill: 'both',
    });
  });
  await Promise.all(off.map((a) => a.finished));

  if (!(await change())) return;
  const lead = area.find((b) => b.e.matches('h1, h2')) ?? area[0];
  const on = blocks.map((b) => {
    const wait = b === lead ? 0 : 40 + clamp((b.y - y0) / Math.max(1, y1 - y0)) * (SCORE * 0.4);
    return b.e.animate([{ clipPath: HIDDEN_RIGHT }, { clipPath: SHOWN }], {
      duration: b === lead ? SCORE * 0.8 : SCORE * 0.5,
      delay: wait,
      easing: 'cubic-bezier(.16,.5,.4,1)',
      fill: 'both',
    });
  });
  for (const a of off) a.cancel();
  if (lead) {
    const r = lead.e.getBoundingClientRect();
    const pin = tool(needle, Math.min(330, innerWidth * 0.5));
    // The point runs along the edge of the new letters and up and down with their strokes.
    pin.animate(
      Array.from({ length: 17 }, (_, i) => ({
        transform: `translate(${r.x + (r.width * i) / 16}px, ${r.y + r.height * (i % 2 ? 0.74 : 0.2)}px) rotate(${-38 + (i % 3) * 3}deg)`,
      })),
      { duration: SCORE * 0.8, easing: 'cubic-bezier(.16,.5,.4,1)', fill: 'both' },
    );
    pin.animate([{ opacity: 1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], {
      duration: SCORE,
      fill: 'both',
    });
  }
  await Promise.all(on.map((a) => a.finished));
  for (const a of on) a.cancel();
  layer.remove();
}

/** Inside the kiln there is no wet clay: the fire flares, and the shelves have other names. */
async function flare(menu: HTMLElement, change: () => Promise<boolean>): Promise<void> {
  const glare = $('.glare', menu);
  if (!glare) return void (await change());
  sound.gust();
  const up = glare.animate([{ opacity: 0 }, { opacity: 1 }], {
    duration: 220,
    easing: 'ease-in',
    fill: 'forwards',
    composite: 'replace',
  });
  await up.finished;
  if (!(await change())) return;
  await glare.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 380, easing: 'ease-out' })
    .finished;
  up.cancel();
}
