import type { Form } from '../state/forms';

/** Rows of clay from the foot to the lip. Each row keeps its own mass, so a stretched wall gets thinner. */
export const ROWS = 96;
export const LIMIT = { rMin: 0.011, rMax: 0.15, hMin: 0.021, hMax: 0.262 };

export interface Clay {
  r: Float32Array;
  z: Float32Array;
  /** Volume of each row, m³. Never changes while the hands work: that is the whole law. */
  mass: Float32Array;
  /** Finger grooves, metres, negative is a hollow. */
  groove: Float32Array;
  /** 0 steady, up to a third while the hand asks for more than the clay will give. */
  shake: number;
  /** The section as the potter threw it. The hand bends that curve and never leaves it altogether. */
  rest: { r: Float32Array; z: Float32Array };
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const smooth = (x: number) => x * x * (3 - 2 * x);

export function wallAt(c: Clay, i: number): number {
  const a = Math.max(0, i - 1);
  const b = Math.min(ROWS - 1, i + 1);
  const ds =
    Math.hypot((c.r[b] ?? 0) - (c.r[a] ?? 0), (c.z[b] ?? 0) - (c.z[a] ?? 0)) / Math.max(1, b - a);
  return clamp(
    (c.mass[i] ?? 0) / (2 * Math.PI * (c.r[i] ?? 1) * Math.max(ds, 1e-5)),
    0.0016,
    0.022,
  );
}

export function throwForm(form: Form): Clay {
  const p = form.outline.map(([r, z]) => [r / 10, z / 10] as const);
  // Centripetal enough for these points: a dense Catmull-Rom, then equal steps along the wall.
  const dense: [number, number][] = [];
  for (let i = 0; i < p.length - 1; i++) {
    const at = (k: number) => p[clamp(k, 0, p.length - 1)] as readonly [number, number];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      const f = (n: 0 | 1) =>
        0.5 *
        (2 * b[n] +
          (c[n] - a[n]) * t +
          (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t * t +
          (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t * t * t);
      dense.push([f(0), f(1)]);
    }
  }
  const last = p[p.length - 1] as readonly [number, number];
  dense.push([last[0], last[1]]);
  const c: Clay = {
    r: new Float32Array(ROWS),
    z: new Float32Array(ROWS),
    mass: new Float32Array(ROWS),
    groove: new Float32Array(ROWS),
    shake: 0,
    rest: { r: new Float32Array(ROWS), z: new Float32Array(ROWS) },
  };
  resample(dense, c);
  c.rest = { r: c.r.slice(), z: c.z.slice() };
  for (let i = 0; i < ROWS; i++) {
    const t = i / (ROWS - 1);
    const wall = form.wall[0] + (form.wall[1] - form.wall[0]) * smooth(Math.min(1, t * 1.15));
    const a = Math.max(0, i - 1);
    const b = Math.min(ROWS - 1, i + 1);
    const ds = Math.hypot((c.r[b] ?? 0) - (c.r[a] ?? 0), (c.z[b] ?? 0) - (c.z[a] ?? 0)) / (b - a);
    c.mass[i] = 2 * Math.PI * (c.r[i] ?? 0) * wall * ds;
    // The rings every thrown pot has: the fingers rise 7 to 12 mm per turn and never press evenly.
    // Each form was thrown on another day: its own pace of the hand, its own slips in it.
    const own = Math.abs(Math.sin(form.price * 12.9898)) % 1;
    const pace = 0.0074 + 0.0046 * own;
    const s0 = arc(c, i);
    const s = s0 + 0.0019 * Math.sin(s0 * 83 + own * 9) + 0.0011 * Math.sin(s0 * 211 + own * 5);
    c.groove[i] =
      -0.0005 *
      (0.6 + 0.7 * own) *
      (0.5 + 0.34 * Math.sin(s * 61 + form.price) + 0.3 * Math.sin(s * 143 + form.price * 2)) *
      Math.max(0, Math.sin((s / pace) * Math.PI * 2)) *
      smooth(clamp(t * 6, 0, 1)) *
      smooth(clamp((1 - t) * 9, 0, 1));
  }
  return c;
}

function arc(c: Clay, i: number): number {
  let s = 0;
  for (let k = 1; k <= i; k++)
    s += Math.hypot((c.r[k] ?? 0) - (c.r[k - 1] ?? 0), (c.z[k] ?? 0) - (c.z[k - 1] ?? 0));
  return s;
}

function resample(dense: [number, number][], c: Clay): void {
  const len = [0];
  for (let i = 1; i < dense.length; i++) {
    const [a, b] = [dense[i - 1] as [number, number], dense[i] as [number, number]];
    len.push((len[i - 1] ?? 0) + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const total = len[len.length - 1] ?? 1;
  let k = 1;
  for (let i = 0; i < ROWS; i++) {
    const s = (i / (ROWS - 1)) * total;
    while (k < dense.length - 1 && (len[k] ?? 0) < s) k++;
    const [a, b] = [dense[k - 1] as [number, number], dense[k] as [number, number]];
    const t = clamp(
      (s - (len[k - 1] ?? 0)) / Math.max(1e-9, (len[k] ?? 0) - (len[k - 1] ?? 0)),
      0,
      1,
    );
    c.r[i] = a[0] + (b[0] - a[0]) * t;
    c.z[i] = Math.max(0, a[1] + (b[1] - a[1]) * t);
  }
}

/** A wedged lump, slapped on the wheel: same rows and mass as `to`, squat and round. */
export function lump(to: Clay): Clay {
  const volume = to.mass.reduce((a, b) => a + b, 0) + Math.PI * (to.r[0] ?? 0) ** 2 * 0.007;
  const radius = Math.cbrt(volume / 1.9);
  const c: Clay = {
    ...to,
    r: new Float32Array(ROWS),
    z: new Float32Array(ROWS),
    groove: new Float32Array(ROWS),
  };
  for (let i = 0; i < ROWS; i++) {
    const a = (i / (ROWS - 1)) * 1.42;
    c.r[i] = radius * (0.86 + 0.14 * Math.sin(a * 2)) * Math.cos(a) ** 0.62;
    c.z[i] = radius * 1.02 * Math.sin(a) ** 0.9;
  }
  return c;
}

export function mix(a: Clay, b: Clay, t: number, out: Clay): void {
  out.rest = b.rest;
  const rise = smooth(clamp(t, 0, 1));
  const open = smooth(clamp((t - 0.22) / 0.78, 0, 1));
  for (let i = 0; i < ROWS; i++) {
    out.z[i] = (a.z[i] ?? 0) + ((b.z[i] ?? 0) - (a.z[i] ?? 0)) * rise;
    out.r[i] = (a.r[i] ?? 0) + ((b.r[i] ?? 0) - (a.r[i] ?? 0)) * open;
    out.mass[i] = b.mass[i] ?? 0;
    out.groove[i] = (b.groove[i] ?? 0) * open;
  }
}

export const clone = (c: Clay): Clay => ({
  r: c.r.slice(),
  z: c.z.slice(),
  mass: c.mass.slice(),
  groove: c.groove.slice(),
  shake: c.shake,
  rest: c.rest,
});

/** Row whose height is nearest to `y`, searched from the outside. */
export function rowAt(c: Clay, y: number, x: number): number {
  let best = 0;
  let d = Infinity;
  for (let i = 0; i < ROWS; i++) {
    const e = Math.hypot((c.z[i] ?? 0) - y, ((c.r[i] ?? 0) - x) * 0.6);
    if (e < d) {
      d = e;
      best = i;
    }
  }
  return best;
}

/**
 * What a pair of hands may ask of this pot. The section is the one the potter threw, times a gentle
 * curve: `tall` stretches it whole, `bend` lets every row out or in. Neither has a wall at its end,
 * the clay only gives less and less, so whatever a stranger does to it, it is still a pot.
 */
const TALLER = 1.5;
const LOWER = 0.76;
const IN = 0.34;
/** A tall pot is a slender one: there is only so much clay on the wheel. */
const slim = (tall: number) => tall ** -0.25;
const top = (z: Float32Array) => z[ROWS - 1] ?? 0.1;
const widest = (r: Float32Array) => r.reduce((a, b) => Math.max(a, b), 0);

const lowest = (c: Clay) => Math.max(LOWER, LIMIT.hMin / top(c.rest.z));
const highest = (c: Clay) => Math.min(TALLER, LIMIT.hMax / top(c.rest.z));
/** A flat pot may not be let out as far as a tall one: that would be a saucer from outer space. */
const out = (c: Clay, tall: number) =>
  Math.min(
    clamp(0.3 + 0.7 * Math.log(tall), 0.07, 0.36),
    Math.log(LIMIT.rMax / (widest(c.rest.r) * slim(tall))),
  );
/** The foot carries the rest and gives way least of all. */
const loose = (i: number) => 0.45 + 0.55 * smooth(clamp(i / 36, 0, 1));

const bend = new Float32Array(ROWS);
/** Reads the clay back as the two numbers above. */
function read(c: Clay): number {
  const tall = clamp(top(c.z) / top(c.rest.z), lowest(c), highest(c));
  const s = slim(tall);
  for (let i = 0; i < ROWS; i++) bend[i] = Math.log((c.r[i] ?? 1) / ((c.rest.r[i] ?? 1) * s));
  return tall;
}
function write(c: Clay, tall: number): void {
  const s = slim(tall);
  for (let i = 0; i < ROWS; i++) {
    c.r[i] = clamp((c.rest.r[i] ?? 0) * s * Math.exp(bend[i] ?? 0), LIMIT.rMin, LIMIT.rMax);
    c.z[i] = (c.rest.z[i] ?? 0) * tall;
  }
}

/** Room left at a row in one direction: 1 free, 0 not a hair further. */
const room = (i: number, way: number, wide: number) => {
  const end = (way > 0 ? wide : IN) * loose(i);
  return clamp((end - Math.sign(way) * (bend[i] ?? 0)) / end, 0, 1);
};

/** Bends the curve round a row by `by`, less where it has already given what it had. */
function press(row: number, by: number, spread: number, wide: number): void {
  for (let i = 0; i < ROWS; i++) {
    const g = 0.16 + 0.84 * Math.exp(-(((i - row) / spread) ** 2) / 2);
    const left = room(i, by, wide);
    const end = (by > 0 ? wide : IN) * loose(i) * left;
    bend[i] =
      (bend[i] ?? 0) + Math.sign(by) * Math.min(Math.abs(by) * g * smooth(left ** 0.6), end);
  }
}

/** Takes out what no hand could have made: too far for this height, or a kink in the curve. */
function ease(c: Clay, tall: number, k: number): void {
  const wide = out(c, tall);
  for (let i = 0; i < ROWS; i++) {
    const b = bend[i] ?? 0;
    bend[i] = b + (clamp(b, -IN * loose(i), wide * loose(i)) - b) * k;
  }
  let before = bend[0] ?? 0;
  for (let i = 1; i < ROWS - 1; i++) {
    const b = bend[i] ?? 0;
    bend[i] = b + ((before + (bend[i + 1] ?? 0)) / 2 - b) * 0.5;
    before = b;
  }
}

/** Clay that comes from an earlier visit is brought within reach of the same hands. */
export function tame(c: Clay): Clay {
  const tall = read(c);
  for (let k = 0; k < 60; k++) ease(c, tall, 1);
  write(c, tall);
  return c;
}

/** One moment of a hand on the wall. `row` is where the fingers hold, dx/dy how far they want to go. */
export function pull(c: Clay, row: number, dx: number, dy: number, dt: number): void {
  let tall = read(c);
  const most = 0.34 * dt;
  const [a, b] = [lowest(c), highest(c)];
  // The row under the finger goes with the finger, and the whole wall goes with the row.
  const lift = clamp(dy, -most, most) / Math.max(c.z[row] ?? 0, top(c.z) * 0.45);
  const above = clamp(
    lift > 0 ? Math.log(b / tall) / Math.log(b) : Math.log(a / tall) / Math.log(a),
    0,
    1,
  );
  tall = clamp(tall * Math.exp(lift * smooth(above ** 0.6)), a, b);
  const wide = out(c, tall);
  const push = clamp(dx, -most, most) / (c.r[row] ?? 0.05);
  const beside = room(row, push, wide);
  press(row, push * smooth(beside ** 0.6), 15, wide);
  ease(c, tall, Math.min(1, dt * 12));
  write(c, tall);

  // Pulled past its end the wall trembles under the fingers, and goes nowhere.
  const held = (want: number, left: number) =>
    clamp(Math.abs(want) / 0.004, 0, 1) * smooth(clamp(1 - left * 5, 0, 1));
  const strain = 0.3 * Math.max(held(dx, beside), held(dy, above));
  c.shake += (strain - c.shake) * Math.min(1, dt * 9);

  // Two fingertips: a hollow with a small ridge pushed up beside it.
  const k = Math.min(1, dt * 9);
  for (let i = Math.max(0, row - 8); i <= Math.min(ROWS - 1, row + 8); i++) {
    const f = (i - row) / 1.7;
    const depth = 0.0011 * Math.exp((-f * f) / 2) - 0.00035 * Math.exp(-((Math.abs(f) - 2.4) ** 2));
    c.groove[i] = (c.groove[i] ?? 0) * (1 - k * Math.exp((-f * f) / 9)) - depth * k;
  }
}

/** What is left of the trembling once the hand is off. Returns true while it moves. */
export function settle(c: Clay, dt: number): boolean {
  if (c.shake === 0) return false;
  c.shake = c.shake < 0.004 ? 0 : c.shake * Math.exp(-dt * 5);
  return true;
}

export interface Sizes {
  height: number;
  belly: number;
  rim: number;
}
export function sizes(c: Clay): Sizes {
  let belly = 0;
  for (const r of c.r) belly = Math.max(belly, r);
  return { height: c.z[ROWS - 1] ?? 0, belly: belly * 2, rim: (c.r[ROWS - 1] ?? 0) * 2 };
}

/** From where to where one measure of this pot can be set, metres. */
export function reach(c: Clay, what: keyof Sizes): [number, number] {
  if (what === 'height') return [top(c.rest.z) * lowest(c), top(c.rest.z) * highest(c)];
  const tall = clamp(top(c.z) / top(c.rest.z), lowest(c), highest(c));
  const now = (what === 'rim' ? (c.rest.r[ROWS - 1] ?? 0) : widest(c.rest.r)) * slim(tall) * 2;
  return [now * Math.exp(-IN), now * Math.exp(out(c, tall))];
}

/** The keyboard's way to the same clay: set one measure, the others follow the material. */
export function measure(c: Clay, what: keyof Sizes, metres: number): void {
  const now = sizes(c)[what];
  if (now <= 0) return;
  let tall = read(c);
  if (what === 'height') tall = clamp(metres / top(c.rest.z), lowest(c), highest(c));
  else {
    const row = what === 'rim' ? ROWS - 1 : c.r.indexOf(widest(c.r));
    const wide = out(c, tall);
    const by = Math.log(metres / now);
    for (let i = 0; i < ROWS; i++) {
      const g = 0.2 + 0.8 * Math.exp(-(((i - row) / 17) ** 2) / 2);
      bend[i] = clamp((bend[i] ?? 0) + by * g, -IN * loose(i), wide * loose(i));
    }
  }
  ease(c, tall, 1);
  write(c, tall);
}

/** How far out the wall stands at a height, going down from the lip; below the foot it is the foot. */
export function wallOut(c: Clay, y: number): number {
  let i = ROWS - 1;
  while (i > 0 && (c.z[i - 1] ?? 0) > y) i--;
  const [z1, z0] = [c.z[i] ?? 0, c.z[i - 1] ?? 0];
  const [r1, r0] = [c.r[i] ?? 0.05, c.r[i - 1] ?? c.r[i] ?? 0.05];
  return z1 > z0 ? r0 + (r1 - r0) * Math.min(1, Math.max(0, (y - z0) / (z1 - z0))) : r1;
}
