import {
  BufferAttribute,
  type BufferGeometry,
  type IUniform,
  MeshDepthMaterial,
  RGBADepthPacking,
} from 'three';

/** Corners in one brick of the model. */
const CORNERS = 72;
/** Share of the whole job that one brick takes. */
const EACH = 0.1;
/** The first brick comes out alone, and for a moment there is only that gap. */
const FIRST = 0.03;
const REST = 0.17;
/** By now the visitor's piece can be seen, and the rest of the wall follows. */
const SEEN = 0.42;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * A kiln is not opened, it is taken down. The two bars that hold the door are drawn out sideways, then
 * every brick is eased forward, turned and carried to one of two piles beside the kiln.
 * `aHome` is the middle of a brick and the moment it starts, `aPile` where it ends up and how it lies.
 */
export const TAKE = /* glsl */ `
attribute vec4 aHome, aPile; uniform float uOut;
void take(inout vec3 p, inout vec3 n){
  float t = clamp((uOut - aHome.w) / ${EACH.toFixed(3)}, 0., 1.); if (t <= 0.) return;
  float pull = smoothstep(0., .42, t), go = smoothstep(.30, 1., t), swing = sin(3.14159 * go), side = sign(aPile.x - aHome.x);
  float a = aPile.w * go + sin(t * 34.) * .030 * pull * (1. - go), b = -side * .42 * swing;
  mat2 ya = mat2(cos(a), -sin(a), sin(a), cos(a)), ro = mat2(cos(b), sin(b), -sin(b), cos(b));
  vec3 q = p - aHome.xyz; q.xy = ro * q.xy; q.xz = ya * q.xz; n.xy = ro * n.xy; n.xz = ya * n.xz;
  p = mix(aHome.xyz + vec3(0., 0., .0625 * pull), aPile.xyz, go) + vec3(0., .055, .115) * swing + q;
}`;

/** The bars stand proud of the frame, so they are told apart by depth. Lengths are in units of the model. */
export const BARS = /* glsl */ `
uniform float uOut;
void draw_(inout vec3 p){
  float bar = step(.0188, p.z), away = smoothstep(.0, .12, uOut);
  p.x += bar * (p.y > .165 ? 1. : -1.) * away * away * 1.05; p.z += bar * smoothstep(0., .03, uOut) * .014;
}`;

/** Shadows have to be cast from where the bricks are, not from where they were. */
export function doorDepth(out: IUniform<number>, bars: boolean): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.customProgramCacheKey = () => `door-depth-${bars ? 1 : 0}`;
  m.onBeforeCompile = (sh) => {
    sh.uniforms['uOut'] = out;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${bars ? BARS : TAKE}`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed = position; ${bars ? 'draw_(transformed);' : 'vec3 n_ = vec3(0.); take(transformed, n_);'}`,
      );
  };
  return m;
}

interface Brick {
  id: number;
  x: number;
  y: number;
  z: number;
}

/** The bricks of the door, and the order in which they come out. */
export class Masonry {
  /** When each brick starts, in order. */
  turns: number[] = [];
  private readonly bricks: Brick[];
  private readonly home: BufferAttribute;
  private readonly pile: BufferAttribute;

  constructor(
    g: BufferGeometry,
    private readonly range: number,
    private readonly at: readonly [number, number, number],
  ) {
    const p = g.getAttribute('position');
    this.bricks = Array.from({ length: Math.floor(p.count / CORNERS) }, (_, id) => {
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      for (let i = id * CORNERS; i < (id + 1) * CORNERS; i++)
        [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, k) => {
          lo[k] = Math.min(lo[k] ?? v, v);
          hi[k] = Math.max(hi[k] ?? v, v);
        });
      const [x, y, z] = lo.map((v, k) => (v + (hi[k] ?? v)) / 2) as [number, number, number];
      return { id, x, y, z };
    });
    this.home = new BufferAttribute(new Float32Array(p.count * 4), 4);
    this.pile = new BufferAttribute(new Float32Array(p.count * 4), 4);
    g.setAttribute('aHome', this.home);
    g.setAttribute('aPile', this.pile);
  }

  /**
   * First a notch, straight down from the crown to the shelf where the visitor's piece stands, so that
   * it is the first thing behind the wall. Then the rest, course by course. Never one from under another.
   */
  notch(px: number, py: number): void {
    const { range, at } = this;
    const order = this.bricks
      .map((b) => {
        const x = b.x * range + at[0];
        const y = b.y * range + at[1];
        const first = Math.abs(x - px) < 0.25 && y > py - 0.04;
        const wait = (first ? 0 : 9) - y + 0.3 * Math.abs(first ? x - px : x);
        return { ...b, first, wait: wait + 0.02 * Math.sin(b.id * 12.9) };
      })
      .sort((a, b) => a.wait - b.wait);
    const early = order.filter((b) => b.first).length;
    const home = this.home.array as Float32Array;
    const pile = this.pile.array as Float32Array;
    const laid = [0, 0];
    this.turns = [];
    order.forEach((b, n) => {
      const turn =
        n === 0
          ? FIRST
          : n < early
            ? lerp(REST, SEEN, n / early)
            : lerp(SEEN, 1 - EACH, ((n - early) / (order.length - 1 - early)) ** 0.8);
      this.turns.push(turn);
      const lean = (laid[1] ?? 0) - (laid[0] ?? 0);
      const right =
        Math.abs(lean) > 8 ? Number(lean < 0) : Number(b.x * range + at[0] > (b.first ? px : 0));
      const k = laid[right] ?? 0;
      laid[right] = k + 1;
      const layer = Math.floor(k / 8);
      const across = ((k % 2) - 0.5) * 0.236;
      const along = (Math.floor((k % 8) / 2) - 1.5) * 0.119;
      const odd = layer % 2 === 1;
      const x = (right ? 1.36 : -1.36) + (odd ? along : across) - at[0];
      const z = 0.66 + (odd ? across : along) - at[2];
      const y = -0.167 + layer * 0.067;
      const lie = (odd ? Math.PI / 2 : 0) + 0.05 * Math.sin(k * 7.3);
      for (let i = b.id * CORNERS; i < (b.id + 1) * CORNERS; i++) {
        home.set([b.x, b.y, b.z, turn], i * 4);
        pile.set([x / range, y / range, z / range, lie], i * 4);
      }
    });
    this.home.needsUpdate = this.pile.needsUpdate = true;
  }
}
