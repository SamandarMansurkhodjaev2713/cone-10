import {
  AddEquation,
  CustomBlending,
  DoubleSide,
  InstancedBufferAttribute,
  InstancedMesh,
  type IUniform,
  Matrix4,
  OneFactor,
  PlaneGeometry,
  ShaderMaterial,
  type Vector4,
  ZeroFactor,
} from 'three';
import { NOISE, noise } from './glsl';

/** The four ports in the floor, between the bag walls and the sides: x, z. */
const PORTS = [
  [-0.7, -0.22],
  [-0.7, -0.7],
  [0.7, -0.22],
  [0.7, -0.7],
] as const;

/** Light of the four burners at a point, wrapped a little because a flame is wide. */
export const BURNERS = /* glsl */ `
uniform vec4 uBurn;
vec3 burners(vec3 w, vec3 n){
  vec3 sum = vec3(0.);
  if (uBurn.x + uBurn.y + uBurn.z + uBurn.w < .004) return sum;
  for (int i = 0; i < 4; i++) {
    vec3 l = vec3(i < 2 ? -.70 : .70, .25, i == 0 || i == 2 ? -.22 : -.70) - w; float d2 = dot(l, l);
    float k = i == 0 ? uBurn.x : i == 1 ? uBurn.y : i == 2 ? uBurn.z : uBurn.w;
    sum += k * max(dot(n, l) / sqrt(d2) * .78 + .22, 0.) / (d2 + .035);
  }
  return sum * vec3(1.05, .40, .10);
}
`;

/**
 * What the fire lights when the whole kiln glows: a column of flame stands behind each bag wall, a bit
 * further back than the ware, so a pot has two burning flanks and a darker face. That, and not the colour,
 * is what makes it solid. The columns beat and lean, and never together.
 */
export const FIRE = /* glsl */ `
uniform float uGas;
float fire(vec3 w, vec3 n){
  float sum = 0.;
  for (int i = 0; i < 2; i++) {
    float s = i == 0 ? -1. : 1., beat = .70 + .60 * vnoise(vec3(uTime * 2.3 + s * 4., w.y * 2.2 - uTime * 1.9, s * 7.));
    vec3 l = vec3(s * .74, clamp(w.y + .12, .1, 1.15), -.64) - w; float d2 = dot(l, l);
    sum += beat * max(dot(n, l) / sqrt(d2) * .86 + .14, 0.) / (d2 * 2.4 + .22);
  }
  return sum * smoothstep(640., 940., uHeat) * (.42 + .58 * uGas);
}
const vec3 FLAME = vec3(2.5, 1.12, .27);
`;

/** Where the tongues stand when the fire goes through the load: x, z, width, height, strength. */
const TONGUES = [
  [-0.68, -0.44, 0.36, 1.35, 1],
  [0.68, -0.44, 0.36, 1.35, 1],
  [-0.46, -0.84, 0.46, 1.5, 0.9],
  [-0.12, -0.86, 0.5, 1.45, 0.75],
  [0.22, -0.84, 0.46, 1.5, 0.8],
  [0.52, -0.86, 0.5, 1.45, 0.9],
  [0.05, -0.47, 0.42, 1.4, 0.28],
] as const;

/** The same gas at full bore: long ribbons that climb behind the ware, straw at the edge and white inside. */
export function blaze(fire: IUniform<number>, time: IUniform<number>): InstancedMesh {
  const sheet = new PlaneGeometry(1, 1).translate(0, 0.5, 0);
  const look = new Float32Array(TONGUES.length * 4);
  TONGUES.forEach(([, , w, h, k], i) => look.set([w, h, k, i * 5.7], i * 4));
  sheet.setAttribute('aLook', new InstancedBufferAttribute(look, 4));
  const material = new ShaderMaterial({
    uniforms: { uFire: fire, uTime: time, ...noise },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    vertexShader: /* glsl */ `
    attribute vec4 aLook; uniform float uFire; varying vec2 vAt; varying float vK, vSeed;
    void main(){
      vK = uFire * aLook.z; vSeed = aLook.w; vAt = vec2(position.x * 2., position.y);
      vec3 foot = instanceMatrix[3].xyz, eye = cameraPosition - foot; vec2 side = normalize(vec2(eye.z, -eye.x));
      vec3 p = foot + vec3(side.x * position.x * aLook.x, position.y * aLook.y, side.y * position.x * aLook.x);
      gl_Position = vK < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
    }`,
    fragmentShader: /* glsl */ `
    uniform float uTime; varying vec2 vAt; varying float vK, vSeed;
    ${NOISE}
    void main(){
      float y = vAt.y, t = uTime;
      float env = smoothstep(1., .30, abs(vAt.x)) * smoothstep(0., .05, y) * smoothstep(1., .62, y);
      if (env < .004) discard;
      float sway = (vnoise(vec3(y * 3.1 - t * 1.3, vSeed, t * .35)) - .5) * 1.1;
      float x = vAt.x + sway;
      /* ribbons: the ridge of a slow noise that is stretched along the way up */
      float a = 1. - abs(vnoise(vec3(x * 2.3 + vSeed, y * 3.2 - t * 1.7, t * .30 + vSeed)) * 2. - 1.);
      float b = 1. - abs(vnoise(vec3(x * 5.1 - vSeed, y * 7.0 - t * 3.1, t * .45 + 3.)) * 2. - 1.);
      float torn = vnoise(vec3(x * 3.0, y * 5.0 - t * 2.4, vSeed + t * .2)) * .74 + vnoise(vec3(x * 11., y * 15. - t * 5.2, vSeed + 2.)) * .26;
      float d = env * smoothstep(.62, 1., a * .74 + b * .30) * smoothstep(.22, .62, torn);
      vec3 c = mix(vec3(1.25, .30, .025), vec3(2.3, 1.10, .24), smoothstep(.10, .55, d));
      c = mix(c, vec3(3.6, 2.75, 1.35), smoothstep(.55, 1., d));
      gl_FragColor = vec4(c * d * vK, 0.);
    }`,
  });
  const mesh = new InstancedMesh(sheet, material, TONGUES.length);
  const m = new Matrix4();
  TONGUES.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, -0.06, z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  return mesh;
}

/** Gas on a low flame: blue where it leaves the port, orange where it runs out of air. */
export function flames(burn: IUniform<Vector4>, time: IUniform<number>): InstancedMesh {
  const sheet = new PlaneGeometry(0.34, 0.66).translate(0, 0.33, 0);
  sheet.setAttribute('aPort', new InstancedBufferAttribute(new Float32Array([0, 1, 2, 3]), 1));
  const material = new ShaderMaterial({
    uniforms: { uBurn: burn, uTime: time, ...noise },
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    // Light adds up; the coverage of the picture behind it stays as it was.
    blending: CustomBlending,
    blendEquation: AddEquation,
    blendSrc: OneFactor,
    blendDst: OneFactor,
    blendSrcAlpha: ZeroFactor,
    blendDstAlpha: OneFactor,
    vertexShader: /* glsl */ `
    attribute float aPort; uniform vec4 uBurn; varying vec2 vAt; varying float vK, vPort;
    void main(){
      vPort = aPort; vK = aPort < .5 ? uBurn.x : aPort < 1.5 ? uBurn.y : aPort < 2.5 ? uBurn.z : uBurn.w;
      vAt = vec2(position.x / .17, position.y / .66);
      vec3 foot = instanceMatrix[3].xyz, eye = cameraPosition - foot; vec2 side = normalize(vec2(eye.z, -eye.x));
      vec3 p = foot + vec3(side.x * position.x, position.y * (.55 + .45 * min(vK, 1.2)), side.y * position.x);
      gl_Position = vK < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * viewMatrix * vec4(p, 1.);
    }`,
    fragmentShader: /* glsl */ `
    uniform float uTime; varying vec2 vAt; varying float vK, vPort;
    ${NOISE}
    void main(){
      float y = vAt.y, s = vPort * 17.3, t = uTime;
      /* the whole tongue leans and snaps back, its edges are torn off upwards */
      float sway = (vnoise(vec3(y * 1.7 - t * 1.5, s, t * .4)) - .5) * y * 1.5;
      float torn = fbm(vec3(vAt.x * 2.1 + sway, y * 3.0 - t * 2.7, s + t * .35));
      float wide = .16 + .34 * sqrt(max(y, 0.)) * (1. - y * .72);
      /* higher up it splits into licks that run ahead of the rest */
      float lick = vnoise(vec3((vAt.x + sway) * 5.2, y * 2.1 - t * 3.3, s + 9.));
      float d = abs(vAt.x + sway) / wide + (torn - .5) * (.5 + 1.7 * y) + (.55 - lick) * 1.5 * smoothstep(.18, .75, y);
      float body = smoothstep(1.02, .28, d) * smoothstep(1., .32, y + (torn - .5) * .75) * smoothstep(.0, .05, y);
      float inner = smoothstep(.75, .0, d) * smoothstep(.62, .1, y);
      vec3 blue = vec3(.035, .11, .50), orange = vec3(1.55, .46, .055), straw = vec3(1.5, .86, .26);
      vec3 c = mix(blue * 1.3, orange, smoothstep(.10, .42, y + (torn - .5) * .35));
      c = mix(c, straw, inner * smoothstep(.12, .34, y) * .75);
      c *= body * body * (1. - .55 * inner * smoothstep(.2, .02, y));
      gl_FragColor = vec4(c * vK * 1.15, 0.);
    }`,
  });
  const mesh = new InstancedMesh(sheet, material, PORTS.length);
  const m = new Matrix4();
  PORTS.forEach(([x, z], i) => mesh.setMatrixAt(i, m.makeTranslation(x, -0.045, z)));
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

/** No two burners breathe together. `k` is how far the gas is open. */
export function breathe(burn: Vector4, k: number, t: number): void {
  const one = (i: number) =>
    k *
    (0.84 +
      0.1 * Math.sin(t * (7.1 + i * 1.3) + i * 2.1) +
      0.07 * Math.sin(t * (12.7 - i * 1.9) + i) +
      0.06 * Math.sin(t * 2.3 + i * 4.4));
  burn.set(one(0), one(1), one(2), one(3));
}
