import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  RGBADepthPacking,
  Sphere,
  Vector3,
  Vector4,
  type IUniform,
} from 'three';
import { BURNERS, FIRE } from './flames';
import { HEAT, NOISE, noise } from './glsl';
import { PATH, type PathTextures } from './path';

export interface CeramicUniforms {
  uLine: IUniform;
  uSkin: IUniform;
  uTurn: IUniform<number>;
  uShake: IUniform<number>;
  uTime: IUniform<number>;
  /** 1 thrown a second ago … 0 bone dry */
  uWet: IUniform<number>;
  /** 0 raw clay … 1 past red heat … 2 stoneware */
  uFired: IUniform<number>;
  /** 0 bare … 1 glazed down to the foot */
  uGlazed: IUniform<number>;
  /** 1 while the glaze is dust from the bucket … 0 molten */
  uRaw: IUniform<number>;
  uGlaze: IUniform<number>;
  uSeed: IUniform<number>;
  /** 0 calm … 1 stood on the hot shelf */
  uRun: IUniform<number>;
  uRust: IUniform<number>;
  uHeat: IUniform<number>;
  /** The finger on the wall: height, how deep its groove shows, how much water it drags */
  uFinger: IUniform<Vector3>;
  uCrackle: IUniform<number>;
  /** 1 when the wheel is fast enough for the eye to smear everything along the turn */
  uBlur: IUniform<number>;
  /** 1 while the burners are lit: only then is there a flame to mirror. */
  uGas: IUniform<number>;
  /** Light coming back up from what the pot stands on. */
  uFloor: IUniform<Vector3>;
  /** The four burners of the kiln, each with its own flicker. */
  uBurn: IUniform<Vector4>;
  /** 0 when only the glow is left, so daylight need not be worked out; else how much of the day it gets. */
  uLit: IUniform<number>;
}

export function ceramicUniforms(path: PathTextures): CeramicUniforms {
  return {
    uLine: { value: path.line },
    uSkin: { value: path.skin },
    uTurn: { value: 0 },
    uShake: { value: 0 },
    uTime: { value: 0 },
    uWet: { value: 0 },
    uFired: { value: 0 },
    uGlazed: { value: 0 },
    uRaw: { value: 0 },
    uGlaze: { value: 1 },
    uSeed: { value: 0 },
    uRun: { value: 0.2 },
    uRust: { value: 0.3 },
    uHeat: { value: 20 },
    uFinger: { value: new Vector3() },
    uCrackle: { value: 0 },
    uBlur: { value: 0 },
    uGas: { value: 1 },
    uFloor: { value: new Vector3() },
    uBurn: { value: new Vector4() },
    uLit: { value: 1 },
  };
}

/** A sheet of `PATH` × `turns` vertices. All shape lives in the textures; this only says which is which. */
export function latheGeometry(turns: number, step = 1): BufferGeometry {
  const g = new BufferGeometry();
  const rows = Math.floor((PATH - 1) / step) + 1;
  const id = new Float32Array(rows * (turns + 1) * 3);
  let k = 0;
  for (let i = 0; i < rows; i++)
    for (let j = 0; j <= turns; j++) {
      id[k++] = Math.min(PATH - 1, i * step);
      id[k++] = j / turns;
      id[k++] = 0;
    }
  const index = new Uint32Array((rows - 1) * turns * 6);
  k = 0;
  for (let i = 0; i < rows - 1; i++)
    for (let j = 0; j < turns; j++) {
      const a = i * (turns + 1) + j;
      const b = a + turns + 1;
      index.set([a, b, a + 1, a + 1, b, b + 1], k);
      k += 6;
    }
  g.setAttribute('position', new BufferAttribute(id, 3));
  // Never read: the normal is worked out from the section. But without the attribute the renderer
  // switches to flat shading, and every triangle of the pot shows in the highlight.
  g.setAttribute('normal', new BufferAttribute(new Int8Array(rows * (turns + 1) * 4), 4, true));
  g.setIndex(new BufferAttribute(index, 1));
  g.boundingSphere = new Sphere(new Vector3(0, 0.1, 0), 0.35);
  return g;
}

/** Raw glaze as it dries on the pot, linear light, in the order of the glazes. */
export const DUST = [
  [0.66, 0.6, 0.54],
  [0.285, 0.118, 0.062],
  [0.5, 0.415, 0.285],
  [0.74, 0.655, 0.585],
  [0.215, 0.07, 0.052],
] as const;

const VERTEX_HEAD = /* glsl */ `
uniform sampler2D uLine; uniform highp sampler2D uSkin; uniform float uTurn, uShake, uTime;
varying vec3 vObj; varying float vPath, vAround, vStep, vTop, vPress;
#ifdef MANY
attribute vec4 aLook; varying vec4 vLook;
#endif
${NOISE}
vec4 lineAt(float i){ return texelFetch(uLine, ivec2(int(clamp(i, 0., ${PATH - 1}.)), 0), 0); }
vec3 around(float r, float y, float a){ return vec3(cos(a) * r, y, sin(a) * r); }
`;

/**
 * Molten glaze. It comes down the wall in runs, each a flat ribbon with a heavy bead at its end, and
 * being glass it mirrors the furnace round it: the courses of brick, the cooler door, and the flames,
 * which are far brighter than any wall and so are the only thing that glints.
 */
const MOLTEN = /* glsl */ `
float run_(vec2 q, float who){
  float a = h31(vec3(who, 3., 1.)), b = h31(vec3(who, 9., 2.)), c = h31(vec3(who, 5., 7.));
  float d = q.y - 1.18 + fract(a + uTime * (.007 + .012 * b)) * 1.45;
  float wide = mix(.13, .30, c) * (1. + .55 * exp(-pow((d - .022) / .030, 2.)));
  float x = (q.x - (c - .5) * .3) / wide;
  float dome = sqrt(max(0., 1. - x * x));
  return dome * smoothstep(-.012, .012, d) * (.45 * exp(-max(0., d) * 2.4) + .55 * exp(-pow((d - .022) / .034, 2.)));
}
vec3 furnace(vec3 r){
  vec3 a = abs(r); float wall = step(a.x, a.z);
  vec2 p = wall > .5 ? r.xy / max(a.z, .05) : r.zy / max(a.x, .05);
  float course = p.y * 3.6, side = p.x * 1.7 + step(1., mod(floor(course), 2.)) * .5;
  float joint = max(smoothstep(.43, .47, abs(fract(course) - .5)), smoothstep(.45, .475, abs(fract(side) - .5)));
  /* where a pixel holds more than a brick there are no joints, only their average */
  joint = mix(joint, .12, smoothstep(.10, .45, length(vec2(dFdx(p.y), dFdy(p.y))) * 3.6 + length(vec2(dFdx(p.x), dFdy(p.x))) * 1.7));
  /* the door is behind the lens, and its brick loses heat to the workshop */
  float door = smoothstep(.30, .62, r.z);
  vec3 c = heat(uHeat - 60. - 210. * door) * (1. - .10 * joint);
  /* four tongues of flame, two on each side, with an edge like cut paper */
  float w = vnoise(vec3(r.z * 3.4, r.y * 2.2 - uTime * 2.1, 3. + step(0., r.x) * 9.)) - .5;
  float reach = .34 + .30 * vnoise(vec3(r.z * 2.6, uTime * 1.4, step(0., r.x) * 5.));
  float at_ = abs(abs(r.z - .12 + w * .32 * clamp(r.y + .9, 0., 1.)) - .27);
  float tongue_ = smoothstep(.115, .085, at_ + .10 * clamp((r.y + .55) / reach, 0., 1.)) * smoothstep(reach, reach - .10, r.y + .35) * smoothstep(.42, .55, a.x);
  return c + vec3(9.5, 6.2, 2.3) * tongue_ * uGas;
}
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform highp sampler2D uSkin; uniform float uTime, uWet, uFired, uGlazed, uRaw, uGlaze, uSeed, uRun, uRust, uHeat, uCrackle, uBlur, uLit; uniform vec3 uFinger, uFloor;
varying vec3 vObj; varying float vPath, vAround, vStep, vTop, vPress;
#ifdef MANY
varying vec4 vLook;
#define GLAZE vLook.x
#define SEED vLook.y
#define RUN vLook.z
#define RUST vLook.w
#else
#define GLAZE uGlaze
#define SEED uSeed
#define RUN uRun
#define RUST uRust
#endif
${NOISE}
${HEAT}
${BURNERS}
${FIRE}
${MOLTEN}
struct Skin { vec3 colour; float rough, coat, coatRough, thick; };
/* Fingers climb about 5.5 mm per turn, so every ring is really one long spiral. */
vec4 skinAt(float p, float around){
  float s = .0055 / max(vStep, 1e-5);
  float a = p + around * s, b = p + (around - 1.) * s;
  return mix(texture2D(uSkin, vec2((a + .5) / ${PATH}., .5)), texture2D(uSkin, vec2((b + .5) / ${PATH}., .5)), around);
}
/* Fine drag lines left by grit under the fingers. */
float drag(float p, float around, float px){
  float y = p * vStep * 1000. + around * 5.5;
  /* a line thinner than a pixel is not drawn: it would only shimmer */
  return mix(vnoise(vec3(y * 1.35, around * 9., 3.)), .5, smoothstep(.30, .75, px * 1.35)) * .6 + mix(vnoise(vec3(y * 3.4, around * 17., 9.)), .5, smoothstep(.30, .75, px * 3.4)) * .4;
}
/* round pits and specks of many sizes, much is the share of cells taken */
float dots(vec3 p, float much){
  p = p * mat3(.80, .36, -.48, -.60, .48, -.64, 0., .80, .60); vec3 i = floor(p); vec3 o = vec3(h31(i), h31(i + 17.), h31(i + 43.));
  float r = .10 + .24 * o.x * o.x; return step(1. - much, o.y) * (1. - smoothstep(r * .7, r, length(fract(p) - .5 - (o - .5) * .3)));
}
float cell(vec3 p){
  vec3 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec3 g = vec3(x, y, z); vec3 q = i + g; vec3 o = vec3(h31(q), h31(q + 17.), h31(q + 43.));
    float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d;
  }
  return b - a;
}
`;

const COLOUR = /* glsl */ `
/* Size of a pixel on the pot, from the lens and the distance. fwidth() of a position is the same over
   a whole triangle and jumps at its edge, and then the mesh shows through the glaze like a weave. */
float px_ = abs(dFdx(vViewPosition.x / vViewPosition.z)) * vViewPosition.z * 1000.;
float facing_ = abs(dot(normalize(vNormal), normalize(vViewPosition)));
float mm = 1.5 * px_ / max(.3, facing_);
vec4 sk = skinAt(vPath, vAround);
float outside = step(vPath, 137.);
float lip = sk.z;
float dragged = drag(vPath, vAround, px_);
vec3 tilted = vObj * mat3(.80, .36, -.48, -.60, .48, -.64, 0., .80, .60);
float grain = mix(fbm(tilted * 420. + SEED), .5, smoothstep(.7, 1.8, mm));
float blotch = fbm(vObj * vec3(26., 18., 26.) + SEED * 3.1);
float grog = dots(vObj * 620., .16) * (1. - smoothstep(.5, 1.3, mm));

/* the bare body, from wet grey clay to toasted stoneware */
vec3 wetClay = vec3(.30, .225, .16), dryClay = vec3(.55, .48, .385), bisque = vec3(.62, .335, .205), stone = vec3(.36, .225, .135);
float smear = mix(1., .12, uBlur);
float film = uWet < .001 ? .5 : smoothstep(.28, .72, fbm(vec3(cos(vAround * 6.2832) * 2.2 * smear, sin(vAround * 6.2832) * 2.2 * smear, vObj.y * 95.)) + sk.y * .3 + .12);
/* the wet hollow right under the finger */
film = max(film, uFinger.z * exp(-pow((vObj.y - uFinger.x) / .011, 2.)));
float damp = uWet * mix(.82, 1., film);
/* It dries from the lip down and in patches: the thin rim is pale by the second day, the foot is the last to let go. */
if (uWet < .6499 && uWet > 0. && uGlazed < .5) {
  float left_ = uWet / .65;
  damp *= smoothstep(0., .34, left_ * 1.55 - clamp(vObj.y / max(vTop, .01), 0., 1.) * .78 - (blotch - .5) * .85 - (1. - outside) * .1 + .05);
}
vec3 body = mix(dryClay, wetClay, smoothstep(.0, .75, damp - blotch * .22 * (1. - uWet)));
body = mix(body, mix(bisque, stone, smoothstep(1., 2., uFired)), smoothstep(0., 1., uFired));
body *= .90 + .16 * grain + .10 * (dragged - .5);
body *= 1. - .22 * smoothstep(.0, -.8, -sk.y) * (1. - uWet * .5);
body = mix(body, body * vec3(.48, .40, .34), grog * smoothstep(.3, 1., uFired) * .8);
body = mix(body, body * 1.12, max(0., -sk.y) * .5);

Skin s;
s.colour = body; s.thick = 0.;
float moist = uWet < .6499 && uGlazed < .5 ? min(uWet, damp * 1.4) : uWet;
s.rough = mix(.9, .42, moist);
/* water stands in the hollows, clings to the drag lines, and is thin where the fingers just wiped */
s.coat = moist * clamp(.80 + film * .4 + sk.y * .3, 0., 1.);
s.coatRough = mix(.13, .018, film) + .035 * dragged;
/* slurry gathers where the wall meets the wheel */
float skirt = uWet * outside * smoothstep(.0075, .0005, vObj.y + (blotch - .5) * .004);
s.colour = mix(s.colour, wetClay * .74, skirt); s.coat = max(s.coat, skirt); s.coatRough = mix(s.coatRough, .04, skirt);
/* the bare foot is toasted where the glaze stops short of it */

float foot = .0055 + .0035 * vnoise(vec3(vAround * 9., SEED, 1.)) + .002 * vnoise(vec3(vAround * 31., SEED, 5.));
float glazeOn = uGlazed;
/* Metres above the line where the glaze stops, and how much of it there is to stop. */
float brim_ = 1., slab_ = 0.;
if (glazeOn > .001 && uLit > .5) {
  /* tongues of glaze: columns that run faster than their neighbours */
  float way = vAround * 6.2832 + (vnoise(vec3(vObj.y * 34., vAround * 7., SEED + 2.)) - .5) * .22;
  float col = fbm(vec3(cos(way) * 5.5, sin(way) * 5.5, SEED * 7. + vObj.y * 13.));
  float fine = vnoise(vec3(cos(way) * 13., sin(way) * 13., SEED * 3. + vObj.y * 19.));
  float tongue = smoothstep(.42, .78, col) * .82 + smoothstep(.5, .9, fine) * .18;
  float level = outside > .5 ? vObj.y : 1.;
  float line_ = foot + (1. - RUN) * .006 - tongue * RUN * .004;
  /* three fingers and a thumb held it by the foot in the bucket, and the glaze never reached under them */
  for (int i = 0; i < 4; i++) {
    float fa = i < 3 ? .10 + float(i) * (.060 + .006 * sin(GLAZE * 2.1)) + .014 * sin(SEED * 5. + GLAZE * 3.7 + float(i) * 2.4) : .62 + .02 * SEED;
    fa += GLAZE * .37 + SEED * .19;
    float da = (fract(vAround - fa + .5) - .5) * 6.2832 * length(vObj.xz) / (i < 3 ? .0068 : .0086);
    /* a fingertip leaves an oval, never a notch */
    line_ = max(line_, foot + (i == 1 ? .0105 : i == 3 ? .0095 : .0078 - .0012 * float(i)) * sqrt(max(0., 1. - da * da)) - .0012 * fine);
  }
  /* the pour: while the glaze is still going on, its front climbs down the pot */
  float front = mix(vTop + .012, -.01, glazeOn) - tongue * .018 * (1. - glazeOn);
  float cover = smoothstep(line_ - .0004, line_ + .0007, level) * (outside > .5 ? smoothstep(front - .0006, front + .0009, vObj.y) : 1.);
  s.colour = mix(s.colour, s.colour * vec3(1.42, .92, .66), exp(-max(0., line_ - level) / .0022) * step(level, line_) * outside * smoothstep(1., 2., uFired) * .8);
  brim_ = outside > .5 ? level - line_ : 1.; slab_ = glazeOn * mix(1., .35, uRaw);
  float roll = exp(-max(0., level - line_) / .0042) * outside;
  float t = .52 + sk.y * .62 - lip * .50 + (sk.w - .45) * .42 + roll * (.30 + .5 * tongue) + (tongue - .4) * (.18 + RUN * .5) * (1. - lip) + (grain - .5) * .10;
  t = clamp(t, .02, 1.6);
  /* thickness as a stiff glaze keeps it: it neither runs in columns nor pools much in the rings */
  float calm = t - (tongue - .4) * (.18 + RUN * .5) * (1. - lip) * .86 - sk.y * .30;
  float edge = 1. - smoothstep(.10, .42, t);
  vec3 g; float gr = .1, gc = 1.;
  int kind = int(GLAZE + .5);
  if (kind == 0) {                                   /* celadon: a green window, darker with depth */
    vec3 through = exp(-t * vec3(1.62, .84, 1.22));
    g = mix(vec3(.60, .565, .47), vec3(.52, .60, .53), .7) * through * 1.42 + vec3(.004, .012, .010);
    g = mix(g, vec3(.50, .43, .32), edge * .30);
    float cr = cell(vObj * 105. + SEED * 11.); float cr2 = cell(vObj * 47. + SEED * 5.);
    float crack = (1. - smoothstep(.012, .05, cr)) * .55 + (1. - smoothstep(.008, .035, cr2)) * .75;
    float want = SEED > .5 && SEED < 1.5 ? .85 : .30;
    g *= 1. - min(1., crack) * max(want, uCrackle) * .55;
    float pin = dots(vObj * 380., .10) * step(1.5, SEED); g = mix(g, vec3(.12, .09, .06), pin * .8);
    gr = .30; gc = 1.;
  } else if (kind == 1) {                            /* tenmoku: black where it is thick, rust where it breaks */
    /* It breaks wherever it is thin. A calm pot shows every ring; by the burner the whole shoulder goes rusty
       and the rings below drown; in a cool corner the rings stay black and oil spots come up. */
    float even = t - (tongue - .4) * (.18 + RUN * .5) * (1. - lip) * .82;
    float down = clamp((vTop - vObj.y) / max(vTop, .01), 0., 1.);
    float calm_ = step(SEED, .5), oily = step(1.5, SEED), rusty = 1. - calm_ - oily;
    float hair = vnoise(vec3(cos(way) * 92., sin(way) * 92., vObj.y * 30. + SEED * 5.)) * .7 + vnoise(vec3(cos(way) * 170., sin(way) * 170., vObj.y * 44.)) * .3;
    float fur = smoothstep(.50, .84, hair) * smoothstep(.02, .07, down) * (1. - smoothstep(.14, .34 + .3 * rusty, down)) * outside;
    /* only the crest of a ring is thin enough, and the glaze never drew back evenly from all of it */
    float bare_ = vnoise(vec3(cos(way) * 1.6, sin(way) * 1.6, vPath * .075 + 4.)), crest = -sk.y + (grain - .5) * .22 + (hair - .5) * .26 + (bare_ - .5) * .75;
    float rings = (smoothstep(.24, .74, crest) * .92 + smoothstep(.02, .45, crest) * .14) * outside * mix(calm_, .22, oily) * (1. - rusty) * (.55 + .45 * smoothstep(1., .25, down));
    float shoulder = rusty * outside * smoothstep(.50, .16, down + (tongue - .4) * .20 + (blotch - .5) * .22 + (hair - .5) * .10) * (.70 + .3 * smoothstep(.30, -.40, sk.y));
    float br = max(max(smoothstep(.34, .05, even + (grain - .5) * .10), fur * (.34 + .3 * rusty)), max(rings, shoulder));
    g = mix(vec3(.011, .0072, .0062), vec3(.33, .098, .022), br);
    g = mix(g, vec3(.47, .225, .075), max(smoothstep(.14, .0, even) * .6, shoulder * smoothstep(.10, -.45, sk.y) * .5));
    /* metal that floated up while the glaze was thick as syrup: crowded, never two the same, in no order */
    vec3 oq = tilted * mix(150., 260., step(.5, vnoise(vObj * 60.))) + blotch * 2.5, oc = floor(oq); float oh = h31(oc + 3.);
    vec3 od = fract(oq) - .5 - (vec3(h31(oc), h31(oc + 7.), h31(oc + 13.)) - .5) * .42;
    float spot = smoothstep(1., .72, length(od) / (.20 + .30 * oh)) * oily * outside * smoothstep(.05, .18, down) * smoothstep(.22, .46, blotch + oh * .14);
    g = mix(g, vec3(.175, .142, .098) * (.55 + .8 * oh), spot * .9);
    gr = .26; gc = 1.;
  } else if (kind == 2) {                            /* ash: dry straw that ran into green rivers */
    float river = smoothstep(.22, 1.06, col * .9 + tongue * .35 + sk.w * .30 + RUN * .16 - .22);
    /* and inside, all the rivers end in one green lake at the bottom */
    float lake = (1. - outside) * smoothstep(.054, .036, length(vObj.xz) + (blotch - .5) * .010); river = max(river, lake);
    g = mix(vec3(.47, .355, .145), vec3(.115, .135, .038), river); g = mix(g, vec3(.075, .125, .062), lake * .85);
    g = mix(g, vec3(.44, .27, .12), edge * .8); g *= .82 + .36 * grain;
    float bare = smoothstep(.62, .80, vnoise(vec3(vAround * 3., vObj.y * 14., SEED * 9.))) * step(1.5, SEED); g = mix(g, body, bare * .85);
    gr = mix(.62, .20, river); gc = mix(.18, 1., river);
  } else if (kind == 3) {                            /* shino: thick white, orange fire where it is thin */
    float thin = smoothstep(.68, .14, calm + (blotch - .5) * .95 + (grain - .5) * .10 - (SEED > .5 && SEED < 1.5 ? .22 : 0.));
    g = mix(vec3(.80, .745, .655), vec3(.60, .185, .055), thin);
    float pin = dots(vObj * 330. + SEED, .20) * (1. - smoothstep(.5, 1.2, mm)); g = mix(g, vec3(.33, .13, .05), pin * .75);
    float smoke = smoothstep(.45, .8, fbm(vObj * vec3(14., 9., 14.) + 4.)) * step(1.5, SEED); g = mix(g, vec3(.235, .22, .21), smoke * .7);
    gr = .46 + .2 * grain; gc = .42;
  } else {                                           /* iron red: brick, nearly brown in the rings */
    g = mix(vec3(.225, .034, .014), vec3(.050, .013, .008), smoothstep(.40, 1.05, calm + sk.y * .16 + (blotch - .5) * .55 + (SEED > .5 && SEED < 1.5 ? .22 : 0.)));
    g = mix(g, vec3(.36, .092, .028), smoothstep(.40, .12, calm + (grain - .5) * .12)); g *= .8 + .4 * grain;
    float gold = dots(vObj * 420. + SEED, .22) * step(1.5, SEED) * smoothstep(.2, .7, blotch); g = mix(g, vec3(.62, .37, .10), gold);
    gr = .34; gc = .85;
  }
  /* Straight from the bucket it is coloured mud: matt, chalky, thin over every ring, and it says nothing
     of what it will be. Behind the front it is wet for a moment, and darker. */
  if (uRaw > .001) {
    vec3 dust = ${DUST.map((c, i) => `${i < 4 ? `kind == ${i} ? ` : ''}vec3(${c.map((v) => v.toFixed(3)).join()})`).join(' : ')};
    float still = smoothstep(.02, .30, calm + (grain - .5) * .16 + (blotch - .5) * .12);
    float curtain = smoothstep(.46, .54, fine * .6 + col * .4) * smoothstep(.35, .0, clamp((vTop - vObj.y) / max(vTop, .01), 0., 1.) - tongue * .5) * outside;
    dust *= .84 + .22 * grain + .26 * (blotch - .5) + .10 * (tongue - .4) + .06 * curtain;
    /* held by the foot, dipped, turned over and dipped again: the two coats overlap along a leaning line */
    float seam = vTop * (.44 + .15 * sin(way + 1.2 + SEED)) - tongue * .011, lap = vObj.y - seam;
    dust *= mix(1.06, .84, smoothstep(-.0004, .0009, lap) * outside) * (1. + .10 * exp(-lap * lap / 2.2e-6) * outside);
    dust = mix(dust, dust * .55, dots(vObj * 520. + SEED, .05) * (1. - smoothstep(.5, 1.3, mm)));
    dust = mix(body * mix(vec3(1.), dust * 1.6, .35), dust, still);
    float wet_ = (1. - smoothstep(.86, 1., glazeOn)) * exp(-max(0., vObj.y - front) / .030) * outside;
    dust *= 1. - .38 * wet_;
    g = mix(g, dust, uRaw); gr = mix(gr, .94, uRaw); gc = mix(gc, .75 * wet_, uRaw); t *= mix(1., .22, uRaw);
  }
  s.colour = mix(body, g, cover);
  s.rough = mix(s.rough, gr, cover); s.coat = mix(s.coat, gc, cover); s.coatRough = mix(s.coatRough, .035 + .06 * (1. - gc), cover);
  s.thick = t * cover;
}
if (uLit > .5) {
  /* under the thick edge of the glaze the clay lies in its shadow */
  s.colour *= 1. - .42 * slab_ * outside * step(brim_, 0.) * exp(min(0., brim_) / .0007);
  /* what the shelf was painted with comes away with the pot: white grains bitten into the foot ring */
  float wash = smoothstep(1., 2., uFired) * smoothstep(.0030, .0006, abs(vObj.y) + (vnoise(vObj * 900.) - .5) * .0036) * smoothstep(.40, .62, vnoise(vObj * 260. + 3.));
  s.colour = mix(s.colour, vec3(.60, .575, .52), wash * .75 * (1. - smoothstep(.6, 1.6, mm)));
}
diffuseColor.rgb = s.colour * (uLit > .5 ? uLit : 1.);
`;

/** Slope of the surface along and around the pot, turned into a new normal. */
const NORMAL = /* glsl */ `
{
  float along = 0.;
  float e = 1.2;
  vec4 a0 = skinAt(vPath - e, vAround), a1 = skinAt(vPath + e, vAround);
  float level = 1. - .55 * clamp(s.thick, 0., 1.);                  /* glaze fills the grooves it sits in */
  along += (a1.x - a0.x) * .001 / (2. * e * vStep) * level * vPress;
  float bump = (drag(vPath + .35, vAround, px_) - drag(vPath - .35, vAround, px_)) * mix(.62, .34, uWet) * (1. - min(1., s.thick * 2.2));
  along += bump * .55;
  float fy = (vObj.y - uFinger.x) / .0055; along += uFinger.y * outside * fy * exp(-fy * fy * .5) * .34;
  { /* one thumbprint, left when the pot was lifted off the wheel */
    vec2 th = vec2((fract(vAround - .335 - SEED * .23 + .5) - .5) * 6.2832 * length(vObj.xz), vObj.y - .0125) * mat2(.94, .34, -.34, .94);
    float in_ = exp(-pow(length(th / vec2(.0062, .0085)), 4.)) * outside * (1. - uBlur) * (1. - min(1., s.thick * 3.));
    float ring_ = length(th * vec2(1.25, 1.) + vec2(.0, .0035) + .0004 * sin(th.yx * 900.));
    along += in_ * (cos(ring_ * 11500.) * .22 * (1. - smoothstep(.14, .24, mm)) * sign(th.y + .0035) - th.y * 26.);
  }
  /* the glaze ends in a rounded edge half a millimetre high, and the light catches it */
  { float q = (brim_ - .00035) / .00045; along += slab_ * .55 * exp(-q * q) * smoothstep(1.6, .5, mm); }
  float gritty = uLit < .5 ? 0. : (vnoise(tilted * 760. + vec3(.4, 0., 0.)) - vnoise(tilted * 760. - vec3(.4, 0., 0.))) * mix(.20, .06, uWet) * (1. - min(1., s.thick * 2.)) * (1. - smoothstep(.3, .9, mm));
  float ripple = s.thick < .001 ? 0. : s.thick * (vnoise(vObj * 34.) - vnoise(vObj * 34. + .35)) * .12;
  normal = normalize(normal - vAlong * (along + ripple) + vAcross * (gritty + ripple));
  coatN = normalize(mix(nonPerturbedNormal, normal, mix(.92, .75, step(.01, s.thick))));
}
`;

/** Shadows need the same spun shape as the pot itself. */
export function ceramicDepth(u: CeramicUniforms): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLine: u.uLine, uTurn: u.uTurn }, noise);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D uLine;')
      .replace(
        '#include <begin_vertex>',
        `vec4 l1 = texelFetch(uLine, ivec2(int(position.x), 0), 0); float a_ = position.y * 6.2831853;
        vec3 transformed = vec3(cos(a_) * l1.x, l1.y, sin(a_) * l1.x);`,
      );
  };
  return m;
}

export interface CeramicOptions {
  /** Instanced, each pot with its own glaze and luck. */
  many?: boolean;
  /** A normal mesh in place of the spun section: the pulled handle of the jug. */
  strap?: boolean;
}

export function ceramic(u: CeramicUniforms, opt: CeramicOptions = {}): MeshPhysicalMaterial {
  const m = new MeshPhysicalMaterial({
    color: new Color(1, 1, 1),
    roughness: 0.8,
    metalness: 0,
    clearcoat: 1,
    side: DoubleSide,
  });
  m.defines = { ...m.defines, ...(opt.many && { MANY: '' }), ...(opt.strap && { STRAP: '' }) };
  m.customProgramCacheKey = () => `ceramic${opt.many ? 'M' : ''}${opt.strap ? 'S' : ''}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, noise);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${VERTEX_HEAD}\nvarying vec3 vAlong, vAcross;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        #ifdef STRAP
          vec3 objectNormal = normal; vPath = 60.; vAround = position.y * 6.; vStep = .001; vTop = uv.x; vPress = 1.;
          vec3 along_ = normalize(vec3(0., 1., 0.) - normal * normal.y + 1e-4), across_ = cross(normal, along_);
          vec3 place = position; vObj = place;
          { float q = uTurn; mat3 spin = mat3(cos(q), 0., -sin(q), 0., 1., 0., sin(q), 0., cos(q)); place = spin * place; objectNormal = spin * objectNormal; along_ = spin * along_; across_ = spin * across_; }
        #else
          float pi_ = position.x, ang = position.y * 6.2831853;
          vec4 l0 = lineAt(pi_ - 1.), l1 = lineAt(pi_), l2 = lineAt(pi_ + 1.);
          vec2 tan2 = normalize(l2.xy - l0.xy + vec2(0., 1e-7));
          vec2 n2 = vec2(tan2.y, -tan2.x);
          vPath = pi_; vAround = position.y; vStep = max(l1.w, 2e-5); vTop = lineAt(123.).y;
          float s_ = .0055 / vStep;
          float gr_ = mix(texture2D(uSkin, vec2((pi_ + position.y * s_ + .5) / ${PATH}., .5)).x, texture2D(uSkin, vec2((pi_ + (position.y - 1.) * s_ + .5) / ${PATH}., .5)).x, position.y) * .001;
          /* The hand never presses the same twice: here it skipped, there it dug in, and no two pots agree where. */
          #ifdef MANY
          float who_ = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].y * 3.17 + instanceMatrix[3].z * 5.93) * 40.;
          #else
          float who_ = 3.;
          #endif
          vPress = mix(.22, 1.5, smoothstep(.22, .80, vnoise(vec3(l1.y * 44. + who_, cos(ang) * .9, sin(ang) * .9 + who_))));
          gr_ *= vPress;
          vec2 rz = l1.xy + n2 * gr_;
          float t_ = clamp(rz.y / max(vTop, .01), 0., 1.);
          /* A lip finished by hand is a few tenths of a millimetre high in one place and low in another. */
          float near_ = smoothstep(.80, 1., t_);
          rz.y += near_ * (.00022 * sin(ang * 2. + 1.3) + .00010 * sin(ang * 5. + .4) + .00005 * sin(ang * 11.));
          rz.x += near_ * (.00012 * sin(ang * 3. + 2.) + .00005 * sin(ang * 8.));
          /* no pot runs perfectly true; a thin one starts to breathe */
          float oval = 1. + (.0035 + uShake * .055) * t_ * t_ * cos(ang * 2. + uTime * uShake * 7.);
          vObj = around(rz.x, rz.y, ang);
          float turned = ang + uTurn;
          vec3 place = around(rz.x * oval, rz.y + uShake * .006 * t_ * t_ * sin(ang * 2. + uTime * 9.), turned);
          place.xz += vec2(cos(uTurn), sin(uTurn)) * .0011 * t_ * (1. + uShake * 5.);
          vec3 out_ = vec3(cos(turned), 0., sin(turned));
          vec3 objectNormal = out_ * n2.x + vec3(0., n2.y, 0.);
          vec3 along_ = out_ * tan2.x + vec3(0., tan2.y, 0.), across_ = vec3(-sin(turned), 0., cos(turned));
        #endif
        #ifdef MANY
          vLook = aLook;
          vAlong = normalize(normalMatrix * mat3(instanceMatrix) * along_); vAcross = normalize(normalMatrix * mat3(instanceMatrix) * across_);
        #else
          vAlong = normalize(normalMatrix * along_); vAcross = normalize(normalMatrix * across_);
        #endif
        `,
      )
      .replace('#include <begin_vertex>', 'vec3 transformed = place;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\n${FRAGMENT_HEAD}\nvarying vec3 vAlong, vAcross;`,
      )
      .replace('#include <color_fragment>', COLOUR)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = s.rough;')
      .replace('#include <normal_fragment_maps>', `vec3 coatN;\n${NORMAL}`)
      .replace('#include <clearcoat_normal_fragment_begin>', 'vec3 clearcoatNormal = coatN;')
      .replace('#include <clearcoat_normal_fragment_maps>', '')
      .replace(
        '#include <emissivemap_fragment>',
        /* glsl */ `
        {
          vec3 up_ = inverseTransformDirection(normal, viewMatrix), back_ = inverseTransformDirection(reflect(-normalize(vViewPosition), coatN), viewMatrix);
          float rim_ = pow(1. - clamp(dot(coatN, normalize(vViewPosition)), 0., 1.), 5.), clear_ = outside * smoothstep(-.002, .022, vObj.y);
          totalEmissiveRadiance += uFloor * clear_ * (s.colour * .55 * smoothstep(.25, -.85, up_.y) + s.coat * (.04 + .5 * rim_) * smoothstep(.0, -.45, back_.y));
          totalEmissiveRadiance += s.colour * burners(cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz, up_) * .062 * (.35 + .65 * outside);
          float wide = mix(1., 1.55, smoothstep(950., 1285., uHeat));
          vec3 out_ = inverseTransformDirection(normal, viewMatrix), here_ = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz;
          float fire_ = fire(here_, out_) * (.18 + .82 * outside) * smoothstep(-.004, .03, vObj.y);
          float cooler = (1. - outside) * 42. + sk.y * 58. - lip * 46. + (blotch - .5) * 40. + (grain - .5) * 26. - up_.y * 34. - smoothstep(.05, .0, vObj.y) * 40. - 24. - out_.z * 74. - (here_.z + .46) * 170.;
          /* molten glaze is glass on the move: it creeps down the wall in strings and waits in every ring */
          if (uGlazed > .5 && uHeat > 1000. && uRaw > .001) {
            /* dust melts in islands, and the islands run together */
            float isle = vnoise(vec3(vObj.xz * 62., vObj.y * 38.)) * .62 + vnoise(vec3(vObj.xz * 190., vObj.y * 120.) + 4.) * .38;
            cooler -= 66. * outside * smoothstep(1000., 1070., uHeat) * smoothstep(-.03, .03, uRaw * 1.12 - .06 - isle);
          }
          float glassy_ = uGlazed > .5 ? smoothstep(1010., 1170., uHeat) * outside * (1. - .9 * uRaw) * smoothstep(.004, .012, vObj.y) : 0.;
          vec3 glint_ = vec3(0.); float veil_ = 0.;
          /* where the wall turns away within a pixel or two, a reflection would only be loose dots */
          float turns_ = 1. - smoothstep(.10, .42, length(fwidth(coatN)));
          if (glassy_ > .001) {
            float lanes = vAround * 17. + (vnoise(vObj * vec3(24., 15., 24.) + SEED) - .5) * .9, who = mod(floor(lanes), 17.) + SEED * 31. + GLAZE * 7.;
            vec2 q = vec2(fract(lanes) - .5, vObj.y / max(vTop, .01));
            float r0 = run_(q, who), rx = run_(q + vec2(.02, 0.), who) - r0, ry = run_(q + vec2(0., .008), who) - r0;
            /* between the runs the skin of the melt is never flat either */
            vec3 slow = vObj * vec3(46., 30., 46.) + vec3(0., uTime * .10, 0.);
            float s0 = vnoise(slow), s1 = vnoise(slow + vec3(.0, .45, .0)) - s0, s2 = vnoise(slow + vec3(.35, 0., -.35)) - s0;
            vec3 skin_ = normalize(coatN - vAcross * (rx * 2.6 + s2 * .42) - vAlong * (ry * 2.4 + s1 * .34));
            vec3 to_ = normalize(vViewPosition);
            float turned_ = 1. - clamp(dot(skin_, to_), 0., 1.);
            float mirror_ = (.10 + .62 * turned_ * turned_ * turned_) * glassy_ * turns_;
            glint_ = furnace(inverseTransformDirection(reflect(-to_, skin_), viewMatrix)) * mirror_;
            veil_ = mirror_;
            /* a bead is thick and a little behind the wall in heat; its edge is where the light bends away */
            cooler -= glassy_ * (r0 * 26. + min(1., length(vec2(rx * 3.2, ry * 2.6))) * 44.);
          }
          totalEmissiveRadiance += heat(uHeat + step(300., uHeat) * cooler * wide) * (.92 + .17 * outside * (dragged - .5)) * (1. - veil_) + FLAME * fire_ * (.30 + .16 * (dragged - .5)) + glint_;
        }`,
      )
      .replace(
        '#include <lights_fragment_maps>',
        'material.clearcoatRoughness = max(.02, s.coatRough);\n#include <lights_fragment_maps>',
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        /* in the glow every wall is as bright as the glass, so its edge has nothing dark to mirror */
        material.clearcoat = s.coat * (1. - smoothstep(420., 800., uHeat)); 
        /* the sun is a wide soft patch in uneven glass; the window keeps its sharp edges */
        material.clearcoatRoughness = max(.115, s.coatRough);
        /* glass has one surface: under it there is colour, and no second, blurred window */
        float under_ = 1. - s.coat * mix(.55, 1., step(.01, s.thick)); material.specularColor *= under_; material.specularColorBlended *= under_; material.specularF90 *= under_;`,
      );
  };
  return m;
}
