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
const FIRST = 0.12;
const REST = 0.25;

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

/** Gives every brick its turn and its place in the pile. Returns the turns, in order. */
export function masonry(g: BufferGeometry, range: number, x0: number, z0: number): number[] {
  const p = g.getAttribute('position');
  const count = Math.floor(p.count / CORNERS);
  const bricks = Array.from({ length: count }, (_, id) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = id * CORNERS; i < (id + 1) * CORNERS; i++)
      [p.getX(i), p.getY(i), p.getZ(i)].forEach((v, k) => {
        lo[k] = Math.min(lo[k] ?? v, v);
        hi[k] = Math.max(hi[k] ?? v, v);
      });
    const [x, y, z] = lo.map((v, k) => (v + (hi[k] ?? v)) / 2) as [number, number, number];
    // Never one from under another: a brick waits for those above it.
    const wait = -y * range + 0.3 * Math.abs(x * range + x0) + 0.02 * Math.sin(id * 12.9);
    return { id, x, y, z, wait };
  }).sort((a, b) => a.wait - b.wait);
  const home = new Float32Array(p.count * 4);
  const pile = new Float32Array(p.count * 4);
  const turns: number[] = [];
  const laid = [0, 0];
  bricks.forEach((b, n) => {
    const turn = n ? REST + (1 - EACH - REST) * (n / (count - 1)) ** 0.8 : FIRST;
    turns[n] = turn;
    const right = b.x * range + x0 > 0 ? 1 : 0;
    const at = laid[right] ?? 0;
    laid[right] = at + 1;
    const layer = Math.floor(at / 8);
    const across = ((at % 2) - 0.5) * 0.236;
    const along = (Math.floor((at % 8) / 2) - 1.5) * 0.119;
    const odd = layer % 2 === 1;
    const x = (right ? 1.36 : -1.36) + (odd ? along : across) - x0;
    const z = 0.66 + (odd ? across : along) - z0;
    const y = -0.167 + layer * 0.067;
    const lie = (odd ? Math.PI / 2 : 0) + 0.05 * Math.sin(at * 7.3);
    for (let i = b.id * CORNERS; i < (b.id + 1) * CORNERS; i++) {
      home.set([b.x, b.y, b.z, turn], i * 4);
      pile.set([x / range, y / range, z / range, lie], i * 4);
    }
  });
  g.setAttribute('aHome', new BufferAttribute(home, 4));
  g.setAttribute('aPile', new BufferAttribute(pile, 4));
  return turns;
}
