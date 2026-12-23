import { BufferAttribute, BufferGeometry, Group, Mesh, type MeshPhysicalMaterial } from 'three';
import { throwForm, wallAt, ROWS } from '../src/gl/clay';
import { ceramic, type CeramicUniforms } from '../src/gl/ceramic';
import { formOf } from '../src/state/forms';

type Point = [number, number, number];
const AROUND = 720;
/** The break is cut finer than the clay's own rows, or its edge comes out as stairs. */
const FINE = 4;
const HIGH = (ROWS - 1) * FINE + 1;
/** Impact point and the lumps the crack ran around: angle, height as a share of the wall. */
const SEEDS: [number, number][] = [
  [1.35, 0.86],
  [0.75, 0.62],
  [1.95, 0.55],
  [1.3, 0.3],
];
/** Wander of the crack line. */
const wander = (a: number, t: number) =>
  Math.sin(a * 5.1 + t * 9) * 0.05 +
  Math.sin(a * 13 - t * 21) * 0.018 +
  Math.sin(a * 47 + t * 60) * 0.004;

/**
 * A pot that cracked in the fire: a dense wall cut along distances to four points.
 * Every shard is closed, with the raw thickness of the wall showing where it broke.
 */
export function shards(u: CeramicUniforms): Group {
  const c = throwForm(formOf('vase'));
  const owner = (i: number, j: number) => {
    const a = (j / AROUND) * Math.PI * 2;
    const t = i / (HIGH - 1);
    let best = 0;
    let d = 0.62 + wander(a * 2, t * 2); // farther than this from every seed the wall held
    SEEDS.forEach(([sa, st], k) => {
      const da = Math.atan2(Math.sin(a - sa), Math.cos(a - sa));
      const e = Math.hypot(da * 0.62, (t - st) * 1.5) + wander(a + k, t) + (k === 0 ? 0.03 : 0);
      if (e < d - 0.16 && e < d) {
        d = e + 0.16;
        best = k + 1;
      }
    });
    return best;
  };
  const at = (list: ArrayLike<number>, i: number) => {
    const k = Math.min(ROWS - 2, Math.floor(i / FINE));
    const f = i / FINE - k;
    return (list[k] ?? 0) * (1 - f) + (list[k + 1] ?? 0) * f;
  };
  const wall = Array.from({ length: ROWS }, (_, i) => wallAt(c, i));
  const point = (i: number, j: number, inner: boolean): Point => {
    const a = (j / AROUND) * Math.PI * 2;
    const b = Math.min(HIGH - 1, i + FINE);
    const p = Math.max(0, i - FINE);
    const dr = at(c.r, b) - at(c.r, p);
    const dz = at(c.z, b) - at(c.z, p);
    const l = Math.hypot(dr, dz) || 1;
    const w = inner ? at(wall, i) : 0;
    const r = at(c.r, i) - (dz / l) * w + at(c.groove, i);
    return [Math.cos(a) * r, at(c.z, i) + (dr / l) * w, Math.sin(a) * r];
  };
  const group = new Group();
  const material: MeshPhysicalMaterial = ceramic(u, { strap: true });
  for (let part = 0; part <= SEEDS.length; part++) {
    const v: number[] = [];
    const add = ([a, b, d, e]: [Point, Point, Point, Point]) => {
      for (const p of [a, b, d, a, d, e]) v.push(...p);
    };
    for (let i = 0; i < HIGH - 1; i++)
      for (let j = 0; j < AROUND; j++) {
        if (owner(i, j) !== part) continue;
        const [A, B, C, D] = [
          [i, j],
          [i + 1, j],
          [i + 1, j + 1],
          [i, j + 1],
        ] as [[number, number], [number, number], [number, number], [number, number]];
        add([point(...A, false), point(...B, false), point(...C, false), point(...D, false)]);
        add([point(...D, true), point(...C, true), point(...B, true), point(...A, true)]);
        const edge = (ni: number, nj: number, P: [number, number], Q: [number, number]) => {
          if (ni >= 0 && ni < HIGH - 1 && owner(ni, (nj + AROUND) % AROUND) === part) return;
          add([point(...Q, false), point(...P, false), point(...P, true), point(...Q, true)]);
        };
        edge(i, j - 1, A, B);
        edge(i + 1, j, B, C);
        edge(i, j + 1, C, D);
        edge(i - 1, j, D, A);
      }
    // The floor belongs to the piece that is still standing.
    if (part === 0)
      for (let j = 0; j < AROUND; j++) {
        const lift = 0.007;
        const up = ([x, , z]: Point): Point => [x, lift, z];
        const low = point(0, j, false);
        const next = point(0, j + 1, false);
        add([[0, lift, 0], up(next), up(low), [0, lift, 0]]);
      }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
    g.setAttribute('uv', new BufferAttribute(new Float32Array((v.length / 3) * 2).fill(0.164), 2));
    g.computeVertexNormals();
    const m = new Mesh(g, material);
    m.castShadow = m.receiveShadow = true;
    m.userData['angle'] = SEEDS[part - 1]?.[0] ?? 0;
    group.add(m);
  }
  return group;
}
