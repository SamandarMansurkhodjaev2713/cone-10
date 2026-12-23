import { Data3DTexture, type IUniform, LinearFilter, RedFormat, RepeatWrapping } from 'three';

const N = 64;
/**
 * The value noise under every surface here, looked up instead of worked out: one read of a small block
 * in place of eight hashes. The numbers in the block are the ones `h31` gives, so the picture is the same.
 */
function block(): Data3DTexture {
  const f = Math.fround;
  const fract = (x: number) => f(x - Math.floor(x));
  const data = new Uint8Array(N ** 3);
  let k = 0;
  for (let z = 0; z < N; z++)
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        let a = fract(f(x * 0.1031));
        let b = fract(f(y * 0.103));
        let c = fract(f(z * 0.0973));
        const d = f(a * f(b + 33.33) + b * f(a + 33.33) + c * f(c + 33.33));
        a = f(a + d);
        b = f(b + d);
        c = f(c + d);
        data[k++] = Math.round(fract(f(f(a + b) * c)) * 255);
      }
  const t = new Data3DTexture(data, N, N, N);
  t.format = RedFormat;
  t.unpackAlignment = 1;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
/** Every material that includes `NOISE` needs this among its uniforms. */
export const noise: { uNoise: IUniform<Data3DTexture> } = { uNoise: { value: block() } };

/** Shader text shared by the pots, the kiln and the air between them. */
export const NOISE = /* glsl */ `
uniform highp sampler3D uNoise;
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = p - i;
  return textureLod(uNoise, (i + f * f * (3. - 2. * f) + .5) / 64., 0.).r;
}
float fbm(vec3 p){ return vnoise(p) * .55 + vnoise(p * 2.03 + 7.1) * .28 + vnoise(p * 4.1 + 3.7) * .17; }
`;

/**
 * Glow of a hot ceramic surface by its temperature in Celsius, linear light.
 * Below 500 the eye sees nothing; then dull red, cherry, orange, and straw at cone 10.
 * The stops follow the hue of a black body; the brightness is squeezed the way a camera's exposure
 * squeezes it, because the real thing is about 400 times brighter at 1285 than at 700.
 */
export const HEAT = /* glsl */ `
vec3 heat(float t){
  vec3 a = vec3(.0), b;
  b = vec3(.13, .0052, .0004);   a = mix(a, b, smoothstep(470., 580., t));
  b = vec3(.42, .018, .0010);  a = mix(a, b, smoothstep(570., 740., t));
  b = vec3(1.02, .10, .004);   a = mix(a, b, smoothstep(720., 920., t));
  b = vec3(1.75, .37, .022);   a = mix(a, b, smoothstep(900., 1090., t));
  b = vec3(2.45, .98, .16);    a = mix(a, b, smoothstep(1070., 1290., t));
  return a;
}
`;
