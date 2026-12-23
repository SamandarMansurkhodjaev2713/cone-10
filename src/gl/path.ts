import {
  DataTexture,
  FloatType,
  HalfFloatType,
  DataUtils,
  LinearFilter,
  NearestFilter,
  RGBAFormat,
} from 'three';
import { type Clay, ROWS, wallAt } from './clay';

/** Samples across the section: up the outside, over the lip, down the inside, to the middle of the floor. */
export const PATH = 264;
const OUT = 124;
const LIP = 14;

export interface PathTextures {
  /** r, y, metres walked, wall */
  line: DataTexture;
  /** groove, hollowness, lipness, glaze run */
  skin: DataTexture;
  height: number;
  belly: number;
}

export function makePath(): PathTextures {
  const line = new DataTexture(new Float32Array(PATH * 4), PATH, 1, RGBAFormat, FloatType);
  line.minFilter = line.magFilter = NearestFilter;
  const skin = new DataTexture(new Uint16Array(PATH * 4), PATH, 1, RGBAFormat, HalfFloatType);
  skin.minFilter = skin.magFilter = LinearFilter;
  return { line, skin, height: 0.1, belly: 0.05 };
}

const pts = new Float32Array(PATH * 2);
const run = new Float32Array(PATH);
const hollow = new Float32Array(PATH);

/** Turns the rows of clay into the closed section the shaders spin around the axis. */
export function writePath(c: Clay, out: PathTextures): void {
  const line = out.line.image.data as unknown as Float32Array;
  const skin = out.skin.image.data as unknown as Uint16Array;
  // Cubic, not linear: a straight line between rows turns the slope in steps, and wet clay shows each one.
  const at = (a: Float32Array, f: number) => {
    const i = Math.min(ROWS - 1.001, Math.max(0, f));
    const k = Math.floor(i);
    const t = i - k;
    const p1 = a[k] ?? 0;
    const p2 = a[k + 1] ?? 0;
    const p0 = k > 0 ? (a[k - 1] ?? 0) : 2 * p1 - p2;
    const p3 = k + 2 < ROWS ? (a[k + 2] ?? 0) : 2 * p2 - p1;
    return (
      p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)))
    );
  };
  const normal = (f: number): [number, number] => {
    const dr = at(c.r, f + 1) - at(c.r, f - 1);
    const dz = at(c.z, f + 1) - at(c.z, f - 1);
    const l = Math.hypot(dr, dz) || 1;
    return [dz / l, -dr / l];
  };
  const floor = 0.0065;
  const last = ROWS - 1;
  const lipWall = wallAt(c, last - 2);
  const [ln, lz] = normal(last - 1);
  const cx = at(c.r, last) - (ln * lipWall) / 2;
  const cy = at(c.z, last) - (lz * lipWall) / 2;
  const tx = -lz;
  const ty = ln;
  let belly = 0;
  for (let i = 0; i < PATH; i++) {
    let r: number;
    let y: number;
    let g = 0;
    let lip = 0;
    if (i < OUT) {
      const f = (i / (OUT - 1)) * last;
      // The trimmed edge at the foot is rounded over about 2 mm, so it throws a real contact shadow.
      const edge = Math.max(0, 1 - at(c.z, f) / 0.002);
      r = at(c.r, f) - 0.0018 * edge * edge;
      y = at(c.z, f);
      g = at(c.groove, f);
      lip = Math.max(0, 1 - (OUT - 1 - i) / 7);
    } else if (i < OUT + LIP) {
      const a = ((i - OUT + 0.5) / LIP) * Math.PI;
      const h = lipWall / 2;
      r = cx + ln * h * Math.cos(a) + tx * h * Math.sin(a);
      y = cy + lz * h * Math.cos(a) + ty * h * Math.sin(a);
      lip = 1;
    } else {
      const k = (i - OUT - LIP) / (PATH - OUT - LIP - 1);
      const wallPart = 0.78;
      if (k < wallPart) {
        const f = (1 - k / wallPart) * last;
        const w = wallAt(c, Math.round(f));
        const [nr, nz] = normal(f);
        r = Math.max(0.002, at(c.r, f) - nr * w);
        y = at(c.z, f) - nz * w;
        // Where the wall meets the floor the inside is a soft curve, not a corner.
        const soft = 0.012;
        y = floor + soft * Math.log(1 + Math.exp((y - floor) / soft)) * 1;
        g = -at(c.groove, f) * 0.6;
        lip = Math.max(0, 1 - (i - OUT - LIP) / 7);
      } else {
        const t = (k - wallPart) / (1 - wallPart);
        const j = Math.floor(OUT + LIP + wallPart * (PATH - OUT - LIP - 1));
        const r0 = pts[j * 2] ?? 0.02;
        const y0 = pts[j * 2 + 1] ?? floor;
        r = r0 * (1 - t);
        y = floor + (y0 - floor) * (1 - t) ** 2.4;
        g = -0.0004 * Math.max(0, Math.sin(r * 700));
      }
    }
    pts[i * 2] = r;
    pts[i * 2 + 1] = y;
    belly = Math.max(belly, r);
    skin[i * 4] = DataUtils.toHalfFloat(g * 1000);
    skin[i * 4 + 2] = DataUtils.toHalfFloat(lip);
  }
  // Hollows and ridges, from the bend of the section: glaze creeps out of the ridges into the hollows.
  let walked = 0;
  for (let i = 0; i < PATH; i++) {
    const p = (k: number, n: 0 | 1) => pts[Math.min(PATH - 1, Math.max(0, k)) * 2 + n] ?? 0;
    const sk = (k: number) =>
      DataUtils.fromHalfFloat(skin[Math.min(PATH - 1, Math.max(0, k)) * 4] ?? 0);
    const step = Math.hypot(p(i, 0) - p(i - 1, 0), p(i, 1) - p(i - 1, 1));
    walked += step;
    const span = 5;
    const chordR = (p(i - span, 0) + p(i + span, 0)) / 2;
    const chordY = (p(i - span, 1) + p(i + span, 1)) / 2;
    const dr = p(i + 1, 0) - p(i - 1, 0);
    const dy = p(i + 1, 1) - p(i - 1, 1);
    const l = Math.hypot(dr, dy) || 1;
    const bend = (chordR - p(i, 0)) * (dy / l) + (chordY - p(i, 1)) * (-dr / l);
    const mean = (sk(i - 4) + sk(i - 3) + sk(i + 3) + sk(i + 4)) / 4;
    hollow[i] = Math.max(-1, Math.min(1, bend * 420 + (mean - sk(i)) * 1.5));
    line[i * 4] = p(i, 0);
    line[i * 4 + 1] = p(i, 1);
    line[i * 4 + 2] = walked;
    line[i * 4 + 3] = step;
  }
  // Glaze runs downhill: gather it from the lip to the foot, let the hollows hold some of it back.
  const top = out.line.image.width ? (pts[(OUT - 1) * 2 + 1] ?? 0.1) : 0.1;
  let load = 0;
  for (let i = OUT - 1; i >= 0; i--) {
    const y = pts[i * 2 + 1] ?? 0;
    load = load * 0.972 + 0.02 + Math.max(0, hollow[i] ?? 0) * 0.03;
    run[i] = load * (0.35 + 0.65 * (1 - y / Math.max(top, 0.01)));
  }
  load = 0;
  for (let i = OUT; i < PATH; i++) {
    load = load * 0.975 + 0.02;
    run[i] = load * 0.9;
  }
  for (let i = 0; i < PATH; i++) {
    skin[i * 4 + 1] = DataUtils.toHalfFloat(hollow[i] ?? 0);
    skin[i * 4 + 3] = DataUtils.toHalfFloat(run[i] ?? 0);
  }
  out.height = c.z[last] ?? 0.1;
  out.belly = belly;
  out.line.needsUpdate = true;
  out.skin.needsUpdate = true;
}
