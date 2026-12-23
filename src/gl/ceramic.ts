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
  type IUniform,
} from 'three';
import { HEAT, NOISE } from './glsl';
import { PATH, type PathTextures } from './path';

export interface CeramicUniforms {
  uLine: IUniform;
  uSkin: IUniform;
  uTurn: IUniform<number>;
  uShake: IUniform<number>;
  uTime: IUniform<number>;
  /** 1 thrown a second ago … 0 bone dry */
  uWet: IUniform<number>;
  /** 0 raw clay … 1 fired once */
  uFired: IUniform<number>;
  /** 0 bare … 1 glazed down to the foot */
  uGlazed: IUniform<number>;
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
    uGlaze: { value: 1 },
    uSeed: { value: 0 },
    uRun: { value: 0.2 },
    uRust: { value: 0.3 },
    uHeat: { value: 20 },
    uFinger: { value: new Vector3() },
    uCrackle: { value: 0 },
    uBlur: { value: 0 },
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
  g.setIndex(new BufferAttribute(index, 1));
  g.boundingSphere = new Sphere(new Vector3(0, 0.1, 0), 0.35);
  return g;
}

const VERTEX_HEAD = /* glsl */ `
uniform sampler2D uLine; uniform highp sampler2D uSkin; uniform float uTurn, uShake, uTime;
varying vec3 vObj; varying float vPath, vAround, vStep, vTop;
#ifdef MANY
attribute vec4 aLook; varying vec4 vLook;
#endif
vec4 lineAt(float i){ return texelFetch(uLine, ivec2(int(clamp(i, 0., ${PATH - 1}.)), 0), 0); }
vec3 around(float r, float y, float a){ return vec3(cos(a) * r, y, sin(a) * r); }
`;

const FRAGMENT_HEAD = /* glsl */ `
uniform highp sampler2D uSkin; uniform float uTime, uWet, uFired, uGlazed, uGlaze, uSeed, uRun, uRust, uHeat, uCrackle, uBlur; uniform vec3 uFinger;
varying vec3 vObj; varying float vPath, vAround, vStep, vTop;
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
struct Skin { vec3 colour; float rough, coat, coatRough, thick; };
/* Fingers climb about 5.5 mm per turn, so every ring is really one long spiral. */
vec4 skinAt(float p, float around){
  float s = .0055 / max(vStep, 1e-5);
  float a = p + around * s, b = p + (around - 1.) * s;
  return mix(texture2D(uSkin, vec2((a + .5) / ${PATH}., .5)), texture2D(uSkin, vec2((b + .5) / ${PATH}., .5)), around);
}
/* Fine drag lines left by grit under the fingers. */
float drag(float p, float around){
  float y = p * vStep * 1000. + around * 5.5;
  return vnoise(vec3(y * 1.35, around * 9., 3.)) * .6 + vnoise(vec3(y * 3.4, around * 17., 9.)) * .4;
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
vec4 sk = skinAt(vPath, vAround);
float outside = step(vPath, 137.);
float lip = sk.z;
float dragged = drag(vPath, vAround);
float grain = fbm(vObj * 420. + SEED);
float blotch = fbm(vObj * vec3(26., 18., 26.) + SEED * 3.1);
float grog = smoothstep(.80, .90, vnoise(vObj * 900.));

/* the bare body, from wet grey clay to toasted stoneware */
vec3 wetClay = vec3(.30, .225, .16), dryClay = vec3(.44, .375, .295), bisque = vec3(.62, .335, .205), stone = vec3(.36, .225, .135);
float smear = mix(1., .12, uBlur);
float film = smoothstep(.28, .72, fbm(vec3(cos(vAround * 6.2832) * 2.2 * smear, sin(vAround * 6.2832) * 2.2 * smear, vObj.y * 95.)) + sk.y * .3 + .12);
/* the wet hollow right under the finger */
film = max(film, uFinger.z * exp(-pow((vObj.y - uFinger.x) / .011, 2.)));
float damp = uWet * mix(.82, 1., film);
vec3 body = mix(dryClay, wetClay, smoothstep(.0, .75, damp - blotch * .22 * (1. - uWet)));
body = mix(body, mix(bisque, stone, smoothstep(1., 2., uFired)), smoothstep(0., 1., uFired));
body *= .90 + .16 * grain + .10 * (dragged - .5);
body *= 1. - .22 * smoothstep(.0, -.8, -sk.y) * (1. - uWet * .5);
body = mix(body, body * vec3(.48, .40, .34), grog * smoothstep(.3, 1., uFired) * .8);
body = mix(body, body * 1.12, max(0., -sk.y) * .5);

Skin s;
s.colour = body; s.thick = 0.;
s.rough = mix(.86, .42, uWet);
/* water stands in the hollows, clings to the drag lines, and is thin where the fingers just wiped */
s.coat = uWet * clamp(.62 + film * .5 + sk.y * .3, 0., 1.);
s.coatRough = mix(.20, .05, film) + .06 * dragged;

float foot = .0055 + .0035 * vnoise(vec3(vAround * 9., SEED, 1.)) + .002 * vnoise(vec3(vAround * 31., SEED, 5.));
float glazeOn = uGlazed;
if (glazeOn > .001) {
  /* tongues of glaze: columns that run faster than their neighbours */
  float col = fbm(vec3(cos(vAround * 6.2832) * 5.5, sin(vAround * 6.2832) * 5.5, SEED * 7. + vObj.y * 5.));
  float fine = vnoise(vec3(cos(vAround * 6.2832) * 13., sin(vAround * 6.2832) * 13., SEED * 3. + vObj.y * 6.));
  float tongue = smoothstep(.42, .78, col) * .82 + smoothstep(.5, .9, fine) * .18;
  float level = outside > .5 ? vObj.y : 1.;
  float line_ = foot + (1. - RUN) * .006 - tongue * RUN * .004;
  /* the pour: while the glaze is still going on, its front climbs down the pot */
  float front = mix(vTop + .012, -.01, glazeOn) - tongue * .018 * (1. - glazeOn);
  float cover = smoothstep(line_ - .0004, line_ + .0007, level) * (outside > .5 ? smoothstep(front - .0006, front + .0009, vObj.y) : 1.);
  float roll = exp(-max(0., level - line_) / .0042) * outside;
  float t = .52 + sk.y * .62 - lip * .50 + (sk.w - .45) * .42 + roll * (.30 + .5 * tongue) + (tongue - .4) * (.18 + RUN * .5) * (1. - lip) + (grain - .5) * .10;
  t = clamp(t, .02, 1.6);
  float edge = 1. - smoothstep(.10, .42, t);
  vec3 g; float gr = .1, gc = 1.;
  int kind = int(GLAZE + .5);
  if (kind == 0) {                                   /* celadon: a green window, darker with depth */
    vec3 through = exp(-t * vec3(1.62, .84, 1.22));
    g = mix(vec3(.60, .565, .47), vec3(.52, .60, .53), .7) * through * 1.42 + vec3(.004, .012, .010);
    g = mix(g, vec3(.52, .40, .27), edge * .55);
    float cr = cell(vObj * 105. + SEED * 11.); float cr2 = cell(vObj * 47. + SEED * 5.);
    float crack = (1. - smoothstep(.012, .05, cr)) * .55 + (1. - smoothstep(.008, .035, cr2)) * .75;
    float want = SEED > .5 && SEED < 1.5 ? .85 : .30;
    g *= 1. - min(1., crack) * max(want, uCrackle) * .55;
    float pin = smoothstep(.83, .87, vnoise(vObj * 640. + 9.)) * step(1.5, SEED); g = mix(g, vec3(.12, .09, .06), pin * .8);
    gr = .30; gc = 1.;
  } else if (kind == 1) {                            /* tenmoku: black where it is thick, rust where it breaks */
    float br = smoothstep(.40, .06, t + (grain - .5) * .14 - RUST * .13);
    g = mix(vec3(.0075, .0048, .0042), vec3(.30, .085, .018), br);
    g = mix(g, vec3(.42, .20, .07), smoothstep(.16, .02, t) * .6);
    float oil = smoothstep(.17, .10, length(fract(vObj * 190. + blotch * 2.) - .5) * (.5 + grain)); g = mix(g, vec3(.17, .125, .085), oil * step(1.5, SEED) * smoothstep(.4, .7, t));
    gr = .26; gc = 1.;
  } else if (kind == 2) {                            /* ash: dry straw that ran into green rivers */
    float river = smoothstep(.40, .92, tongue + sk.w * .30 + RUN * .16 - .10);
    g = mix(vec3(.47, .355, .145), vec3(.115, .135, .038), river);
    g = mix(g, vec3(.44, .27, .12), edge * .8); g *= .82 + .36 * grain;
    float bare = smoothstep(.62, .80, vnoise(vec3(vAround * 3., vObj.y * 14., SEED * 9.))) * step(1.5, SEED); g = mix(g, body, bare * .85);
    gr = mix(.62, .20, river); gc = mix(.18, 1., river);
  } else if (kind == 3) {                            /* shino: thick white, orange fire where it is thin */
    float thin = smoothstep(.62, .16, t + (blotch - .5) * .55 - (SEED > .5 && SEED < 1.5 ? .22 : 0.));
    g = mix(vec3(.80, .745, .655), vec3(.60, .185, .055), thin);
    float pin = smoothstep(.78, .86, vnoise(vObj * 520. + SEED)); g = mix(g, vec3(.33, .13, .05), pin * .75);
    float smoke = smoothstep(.45, .8, fbm(vObj * vec3(14., 9., 14.) + 4.)) * step(1.5, SEED); g = mix(g, vec3(.235, .22, .21), smoke * .7);
    gr = .46 + .2 * grain; gc = .42;
  } else {                                           /* iron red: brick, nearly brown in the rings */
    g = mix(vec3(.235, .032, .013), vec3(.042, .012, .008), smoothstep(.45, 1.05, t + (SEED > .5 && SEED < 1.5 ? .25 : 0.)));
    g = mix(g, vec3(.44, .12, .035), edge); g *= .8 + .4 * grain;
    float gold = smoothstep(.86, .90, vnoise(vObj * 480. + SEED)) * step(1.5, SEED) * smoothstep(.2, .7, blotch); g = mix(g, vec3(.62, .37, .10), gold);
    gr = .34; gc = .85;
  }
  s.colour = mix(body, g, cover);
  s.rough = mix(s.rough, gr, cover); s.coat = mix(s.coat, gc, cover); s.coatRough = mix(s.coatRough, .035 + .06 * (1. - gc), cover);
  s.thick = t * cover;
}
diffuseColor.rgb = s.colour;
`;

/** Slope of the surface along and around the pot, turned into a new normal. */
const NORMAL = /* glsl */ `
{
  float along = 0.;
  float e = 1.2;
  vec4 a0 = skinAt(vPath - e, vAround), a1 = skinAt(vPath + e, vAround);
  float level = 1. - .55 * clamp(s.thick, 0., 1.);                  /* glaze fills the grooves it sits in */
  along += (a1.x - a0.x) * .001 / (2. * e * vStep) * level;
  float bump = (drag(vPath + .35, vAround) - drag(vPath - .35, vAround)) * mix(.62, .34, uWet) * (1. - min(1., s.thick * 2.2));
  along += bump * .55;
  float fy = (vObj.y - uFinger.x) / .0055; along += uFinger.y * outside * fy * exp(-fy * fy * .5) * .34;
  float gritty = (vnoise(vObj * 760. + vec3(.4, 0., 0.)) - vnoise(vObj * 760. - vec3(.4, 0., 0.))) * mix(.20, .06, uWet) * (1. - min(1., s.thick * 2.));
  float ripple = s.thick * (vnoise(vObj * 34.) - vnoise(vObj * 34. + .35)) * .12;
  normal = normalize(normal - vAlong * (along + ripple) + vAcross * (gritty + ripple));
  coatN = normalize(mix(nonPerturbedNormal, normal, mix(.92, .75, step(.01, s.thick))));
}
`;

/** Shadows need the same spun shape as the pot itself. */
export function ceramicDepth(u: CeramicUniforms): MeshDepthMaterial {
  const m = new MeshDepthMaterial({ depthPacking: RGBADepthPacking });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uLine: u.uLine, uTurn: u.uTurn });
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
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>\n${VERTEX_HEAD}\nvarying vec3 vAlong, vAcross;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `
        #ifdef STRAP
          vec3 objectNormal = normal; vPath = 60.; vAround = position.y * 6.; vStep = .001; vTop = uv.x;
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
          vec2 rz = l1.xy + n2 * gr_;
          float t_ = clamp(rz.y / max(vTop, .01), 0., 1.);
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
          float wide = mix(1., 1.55, smoothstep(950., 1285., uHeat));
          float cooler = (1. - outside) * 42. + sk.y * 30. - lip * 40. + (blotch - .5) * 40. - smoothstep(.05, .0, vObj.y) * 40. - 20. - inverseTransformDirection(normal, viewMatrix).z * 104. + abs(inverseTransformDirection(normal, viewMatrix).x) * 26.;
          totalEmissiveRadiance += heat(uHeat + step(300., uHeat) * cooler * wide) * (.94 + .07 * outside * (dragged - .5));
        }`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        material.clearcoat = s.coat; material.clearcoatRoughness = max(.02, s.coatRough);`,
      );
  };
  return m;
}
