/** Corners in one brick of the model. */
const CORNERS = 72;

/**
 * Cut bricks between the arch and the two shoulders of the kiln, where the model has only mortar.
 * Middle of the course, then from and to, in metres. Their ends lie under the arch.
 */
const GAPS: [number, number, number][] = [
  [1.26, -1.013, -0.905],
  [1.326, -1.129, -0.96],
  [1.393, -1.013, -0.89],
  [1.459, -0.897, -0.79],
  [1.525, -0.78, -0.68],
  [1.591, -0.664, -0.53],
  [1.657, -0.547, -0.31],
  [1.723, -0.198, 0.032],
  [1.723, 0.035, 0.265],
  [1.657, 0.3, 0.381],
  [1.591, 0.53, 0.731],
  [1.525, 0.68, 0.847],
  [1.459, 0.79, 0.964],
  [1.393, 0.89, 1.08],
  [1.326, 0.96, 1.129],
  [1.26, 0.905, 1.08],
  [1.193, 0.86, 0.964],
];
/** They stand a joint deeper than their neighbours, so the arch lies over their ends. */
const DEEPER = 0.007;

interface Brick {
  position: Int16Array<ArrayBuffer>;
  normal: Int8Array<ArrayBuffer>;
  tone: Uint8Array<ArrayBuffer>;
  skin: Uint16Array<ArrayBuffer>;
  index: Uint32Array<ArrayBuffer>;
}

const join = <T extends Int16Array | Int8Array | Uint8Array | Uint16Array | Uint32Array>(
  a: T,
  b: number[],
): T => {
  const out = new (a.constructor as new (n: number) => T)(a.length + b.length);
  out.set(a);
  out.set(b, a.length);
  return out;
};

/** Copies bricks that are already there, cut to length. Four numbers a corner, two for the picture. */
export function infill(b: Brick, range: number): Brick {
  const unit = range / 32767;
  const count = b.position.length / 4 / CORNERS;
  const span = (id: number, k: number): [number, number] => {
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = id * CORNERS; i < (id + 1) * CORNERS; i++) {
      const v = (b.position[i * 4 + k] ?? 0) * unit;
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    return [lo, hi];
  };
  // Whole bricks lying flat: no wedges of the arch among them.
  const good: { id: number; x: [number, number]; y: [number, number] }[] = [];
  for (let id = 0; id < count && good.length < 24; id++) {
    const x = span(id, 0);
    const y = span(id, 1);
    if (x[1] - x[0] > 0.1 && Math.abs(y[1] - y[0] - 0.066) < 0.003) good.push({ id, x, y });
  }
  if (good.length < 12) return b;
  const faces = new Map<number, number[]>();
  for (const v of b.index) {
    const id = Math.floor(v / CORNERS);
    const list = faces.get(id);
    if (list) list.push(v - id * CORNERS);
    else faces.set(id, [v - id * CORNERS]);
  }
  const position: number[] = [];
  const normal: number[] = [];
  const tone: number[] = [];
  const skin: number[] = [];
  const index: number[] = [];
  let next = count * CORNERS;
  GAPS.forEach(([y, x0, x1], n) => {
    const src = good[(n * 7 + 2) % good.length];
    if (!src) return;
    const long = (x1 - x0) / (src.x[1] - src.x[0]);
    const up = y - (src.y[0] + src.y[1]) / 2;
    for (let i = src.id * CORNERS; i < (src.id + 1) * CORNERS; i++) {
      const p = (k: number) => (b.position[i * 4 + k] ?? 0) * unit;
      position.push(
        Math.round((x0 + (p(0) - src.x[0]) * long) / unit),
        Math.round((p(1) + up) / unit),
        Math.round((p(2) - DEEPER) / unit),
        b.position[i * 4 + 3] ?? 0,
      );
      for (let k = 0; k < 4; k++) {
        normal.push(b.normal[i * 4 + k] ?? 0);
        tone.push(b.tone[i * 4 + k] ?? 0);
      }
      skin.push(b.skin[i * 2] ?? 0, b.skin[i * 2 + 1] ?? 0);
    }
    for (const v of faces.get(src.id) ?? []) index.push(v + next);
    next += CORNERS;
  });
  return {
    position: join(b.position, position),
    normal: join(b.normal, normal),
    tone: join(b.tone, tone),
    skin: join(b.skin, skin),
    index: join(b.index, index),
  };
}
