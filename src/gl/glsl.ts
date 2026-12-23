/** Shader text shared by the pots, the kiln and the air between them. */
export const NOISE = /* glsl */ `
float h11(float n){ return fract(sin(n * 127.1) * 43758.5453); }
float h31(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p){
  vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h31(i), h31(i + vec3(1,0,0)), f.x), mix(h31(i + vec3(0,1,0)), h31(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h31(i + vec3(0,0,1)), h31(i + vec3(1,0,1)), f.x), mix(h31(i + vec3(0,1,1)), h31(i + vec3(1,1,1)), f.x), f.y), f.z);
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
