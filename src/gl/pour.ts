import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DynamicDrawUsage,
  Mesh,
  MeshPhysicalMaterial,
  Sphere,
  Vector3,
} from 'three';
import { DUST } from './ceramic';

const RINGS = 66;
/** Of these, so many are in the air; the rest lie on the pot, where the shape turns. */
const FALLING = 22;
const ROUND = 22;
/** Rings kept for the two ends, where the stream closes round itself. */
const CAP = 9;
const BODY = RINGS - 2 * CAP;
const DROP = 0.017;
const THREAD = 0.075;
/** Speed at the lip of the jug, out of the picture, m/s, and how high above the pot it is, m. */
const SPEED = 0.55;
const ABOVE = 0.34;
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Wet, each glaze is a good deal darker than the dust it dries to. */
const WET = 0.62;

/**
 * Raw glaze poured over the lip from a jug held above the picture. It thins as it falls, the way
 * anything poured does, braids a little, and lies down on the shoulder where it lands.
 */
export class Pour {
  readonly mesh: Mesh<BufferGeometry, MeshPhysicalMaterial>;
  /** Where it meets the pot. */
  readonly lands: [number, number, number] = [0, 0, 0];
  private readonly p: BufferAttribute;
  private readonly n: BufferAttribute;
  private readonly mud = DUST.map(([r, g, b]) => new Color().setRGB(r * WET, g * WET, b * WET));

  constructor() {
    const g = new BufferGeometry();
    const count = RINGS * (ROUND + 1);
    this.p = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
    this.n = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage);
    g.setAttribute('position', this.p);
    g.setAttribute('normal', this.n);
    const index: number[] = [];
    for (let i = 0; i < RINGS - 1; i++)
      for (let j = 0; j < ROUND; j++) {
        const a = i * (ROUND + 1) + j;
        const b = a + ROUND + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    g.setIndex(index);
    this.mesh = new Mesh(
      g,
      new MeshPhysicalMaterial({ roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.06 }),
    );
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    g.boundingSphere = new Sphere(new Vector3(), 1);
    this.mesh.visible = false;
  }

  /**
   * `k` is how much of the pour is over, `height` where the rim is, and `wall` how far out the pot
   * stands at any height below it.
   */
  set(k: number, glaze: number, height: number, wall: (y: number) => number, time: number): void {
    const on = k > 0.002 && k < 0.985;
    this.mesh.visible = on;
    if (!on) return;
    this.mesh.material.color.copy(this.mud[glaze] ?? (this.mud[1] as Color));
    // It lands on the near side of the lip, a little to the right, and runs down over the shoulder.
    const side = 0.62;
    const [dx, dz] = [Math.sin(side), Math.cos(side)];
    const run = Math.min(0.062, height * 0.44);
    const long = ABOVE + run;
    // The first of it falls in; at the end the jug is lifted and the last of it falls after.
    const head = smooth(0, 0.07, k) * long;
    const tail = smooth(0.84, 0.985, k) ** 1.6 * long;
    const rim = wall(height);
    this.lands[0] = dx * rim;
    this.lands[1] = height + 0.002;
    this.lands[2] = dz * rim;
    const p = this.p.array as Float32Array;
    const n = this.n.array as Float32Array;
    let o = 0;
    for (let i = 0; i < RINGS; i++) {
      // The ends get rings of their own, closer and closer: a drop with corners is a pencil.
      const from = Math.min(tail + THREAD, (tail + head) / 2);
      const to = Math.max(head - DROP, (tail + head) / 2);
      const m = Math.min(Math.max(i - CAP, 0), BODY - 1);
      const whole =
        m < FALLING ? (m / FALLING) * ABOVE : ABOVE + ((m - FALLING) / (BODY - 1 - FALLING)) * run;
      const s =
        i < CAP
          ? tail + (from - tail) * (1 - Math.cos((i / CAP) * (Math.PI / 2)))
          : i >= RINGS - CAP
            ? head - (head - to) * (1 - Math.cos(((RINGS - 1 - i) / CAP) * (Math.PI / 2)))
            : Math.min(Math.max(whole, from), Math.max(from, to));
      const air = Math.min(s, ABOVE);
      const down = Math.max(0, s - ABOVE) / run;
      const speed = Math.sqrt(SPEED * SPEED + 2 * 9.8 * air);
      // What the lip of the jug let through is the same everywhere, so where it is faster it is thinner.
      let r = 0.0098 * Math.sqrt(SPEED / speed);
      const braid = Math.sin(s * 74 - time * 21) * 0.1 + Math.sin(s * 31 - time * 13 + 1) * 0.12;
      // It falls in as a drop, and what comes last is drawn out to a thread.
      const drop = 1 - Math.min(1, (head - s) / DROP);
      const thread = tail > 0 ? 1 - Math.min(1, (s - tail) / THREAD) : 0;
      r *= Math.sqrt(Math.max(0, 1 - drop * drop)) * (1 - thread) ** 0.7;
      // On the wall it opens like a leaf, grows thin, and at the tip has gone into the coat below it.
      const flat = smooth(0, 0.62, down);
      const tip = Math.sqrt(Math.max(0, 1 - Math.max(0, (down - 0.42) / 0.58) ** 2));
      const across = r * (1 + braid * (1 - 0.6 * flat)) * (1 + flat * 2.5) * tip;
      const deep = r * (1 - braid * 0.7) * (1 - 0.78 * smooth(0, 0.5, down)) * tip;
      const sway = 0.0016 * Math.sin(time * 5.1 + s * 9) * (1 - s / long) * 2.2;
      const y = air < ABOVE ? height + ABOVE - air : height - down * run;
      const out = wall(Math.min(y, height)) - deep * (0.3 + 0.62 * flat);
      const drift = sway + down * 0.0035 * Math.sin(time * 2.3 - down * 4);
      const cx = dx * out + drift * dz;
      const cz = dz * out - drift * dx;
      for (let j = 0; j <= ROUND; j++) {
        const a = (j / ROUND) * Math.PI * 2 + braid * 1.4 * (1 - flat);
        const [c, d] = [Math.cos(a), Math.sin(a)];
        // Across the wall, and out from it.
        p[o] = cx + dz * c * across + dx * d * deep;
        p[o + 1] = y;
        p[o + 2] = cz - dx * c * across + dz * d * deep;
        const nx = c * deep;
        const nz = d * across;
        const l = Math.hypot(nx, nz) || 1;
        n[o] = (dz * nx + dx * nz) / l;
        n[o + 1] = 0.12 - drop * 1.6 + thread * 0.3;
        n[o + 2] = (-dx * nx + dz * nz) / l;
        o += 3;
      }
    }
    this.p.needsUpdate = true;
    this.n.needsUpdate = true;
  }
}
