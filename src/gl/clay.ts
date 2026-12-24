import type { Form } from '../state/forms';

/** Rows of clay from the foot to the lip. Each row keeps its own mass, so a stretched wall gets thinner. */
export const ROWS = 96;
/** Thinnest wall that still stands, metres. Below SOFT it starts to shake. */
const THIN = 0.0026;
const SOFT = 0.0036;
export const LIMIT = { rMin: 0.011, rMax: 0.15, hMin: 0.028, hMax: 0.262 };

export interface Clay {
  r: Float32Array;
  z: Float32Array;
  /** Volume of each row, m³. Never changes while the hands work: that is the whole law. */
  mass: Float32Array;
  /** Finger grooves, metres, negative is a hollow. */
  groove: Float32Array;
  /** 0 steady … 1 about to fold. */
  shake: number;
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
  };
  resample(dense, c);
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
 * One moment of a hand on the wall. `row` is where the fingers hold, dx/dy how far they want to go.
 * Wet clay gives way in proportion to its thickness; a thin wall slips under the fingers instead.
 */
export function pull(c: Clay, row: number, dx: number, dy: number, dt: number): void {
  const sigma = 8.5;
  const give = clamp((wallAt(c, row) - THIN) / 0.0032, 0.06, 1);
  const most = 0.32 * dt;
  const push = clamp(dx, -most, most) * give;
  const lift = clamp(dy, -most, most) * (dy > 0 ? give : 1);
  const height = c.z[ROWS - 1] ?? 0.1;
  const up = lift > 0 ? Math.min(lift, LIMIT.hMax - height) : Math.max(lift, LIMIT.hMin - height);
  for (let i = 0; i < ROWS; i++) {
    const g = Math.exp(-(((i - row) / sigma) ** 2) / 2);
    c.r[i] = clamp((c.r[i] ?? 0) + push * g, LIMIT.rMin, LIMIT.rMax);
    const carried =
      i >= row ? 1 : smooth(row === 0 ? 1 : i / row) * 0.5 + (0.5 * i) / Math.max(1, row);
    c.z[i] = Math.max(0, (c.z[i] ?? 0) + up * carried);
    // Two fingertips: a hollow with a small ridge pushed up beside it.
    const f = (i - row) / 1.7;
    const depth = 0.0011 * Math.exp((-f * f) / 2) - 0.00035 * Math.exp(-((Math.abs(f) - 2.4) ** 2));
    const k = Math.min(1, dt * 9);
    if (Math.abs(f) < 5)
      c.groove[i] = (c.groove[i] ?? 0) * (1 - k * Math.exp((-f * f) / 9)) - depth * k;
  }
  relax(c, row, 0.22);
}

function relax(c: Clay, row: number, strength: number): void {
  for (let i = 1; i < ROWS - 1; i++) {
    const near = Math.exp(-(((i - row) / 16) ** 2)) * strength;
    c.r[i] = (c.r[i] ?? 0) + (((c.r[i - 1] ?? 0) + (c.r[i + 1] ?? 0)) / 2 - (c.r[i] ?? 0)) * near;
    c.z[i] =
      (c.z[i] ?? 0) + (((c.z[i - 1] ?? 0) + (c.z[i + 1] ?? 0)) / 2 - (c.z[i] ?? 0)) * near * 0.6;
  }
  c.r[ROWS - 1] =
    (c.r[ROWS - 1] ?? 0) * 0.96 + (2 * (c.r[ROWS - 2] ?? 0) - (c.r[ROWS - 3] ?? 0)) * 0.04;
  c.z[0] = 0;
  for (let i = 1; i < ROWS; i++) {
    const below = c.z[i - 1] ?? 0;
    c.z[i] = Math.max(below + 0.00012, c.z[i] ?? 0);
    // Clay will not hang out over the air further than this.
    const reach = Math.max(0.0021, ((c.z[i] ?? 0) - below) * 3.2);
    c.r[i] = clamp(c.r[i] ?? 0, (c.r[i - 1] ?? 0) - reach, (c.r[i - 1] ?? 0) + reach);
  }
}

/** What the clay does by itself between touches: a thin rim sways, sinks and flares. Returns true while moving. */
export function settle(c: Clay, dt: number, spinning: number): boolean {
  let weak = 0;
  for (let i = 40; i < ROWS; i++)
    weak = Math.max(weak, clamp((SOFT - wallAt(c, i)) / (SOFT - THIN), 0, 1));
  const target = weak * spinning;
  c.shake += (target - c.shake) * Math.min(1, dt * (target > c.shake ? 2.2 : 1.4));
  if (c.shake < 0.004 && target === 0) {
    c.shake = 0;
    return false;
  }
  if (weak > 0.35 && spinning > 0.3) {
    const sink = (weak - 0.35) * 0.0075 * dt;
    const top = c.z[ROWS - 1] ?? 0;
    for (let i = 30; i < ROWS; i++) {
      const t = smooth((i - 30) / (ROWS - 30));
      if (top > LIMIT.hMin) c.z[i] = (c.z[i] ?? 0) - sink * t;
      // The slumping wall folds back on itself and gets thicker, so it stops by itself.
      c.r[i] = clamp((c.r[i] ?? 0) - sink * 0.25 * t, LIMIT.rMin, LIMIT.rMax);
    }
  }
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

/** The keyboard's way to the same clay: set one measure, the others follow the material. */
export function measure(c: Clay, what: keyof Sizes, metres: number): void {
  const now = sizes(c)[what];
  if (now <= 0) return;
  if (what === 'height') {
    const k = clamp(metres, LIMIT.hMin, LIMIT.hMax) / now;
    for (let i = 0; i < ROWS; i++) c.z[i] = (c.z[i] ?? 0) * k;
    return;
  }
  const k = clamp(metres / 2, LIMIT.rMin, LIMIT.rMax) / (now / 2);
  let widest = 0;
  for (let i = 0; i < ROWS; i++) if ((c.r[i] ?? 0) > (c.r[widest] ?? 0)) widest = i;
  const centre = what === 'rim' ? ROWS - 1 : Math.min(widest, ROWS - 20);
  const spread = what === 'rim' ? 14 : 24;
  for (let i = 0; i < ROWS; i++) {
    const g = Math.exp(-(((i - centre) / spread) ** 2));
    c.r[i] = clamp((c.r[i] ?? 0) * (1 + (k - 1) * g), LIMIT.rMin, LIMIT.rMax);
  }
}

/** How far out the wall stands at a height, going down from the lip; below the foot it is the foot. */
export function wallOut(c: Clay, y: number): number {
  let i = ROWS - 1;
  while (i > 0 && (c.z[i - 1] ?? 0) > y) i--;
  const [z1, z0] = [c.z[i] ?? 0, c.z[i - 1] ?? 0];
  const [r1, r0] = [c.r[i] ?? 0.05, c.r[i - 1] ?? c.r[i] ?? 0.05];
  return z1 > z0 ? r0 + (r1 - r0) * Math.min(1, Math.max(0, (y - z0) / (z1 - z0))) : r1;
}
