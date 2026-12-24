import {
  CircleGeometry,
  Color,
  DirectionalLight,
  Group,
  LatheGeometry,
  Mesh,
  MeshPhysicalMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  ShadowMaterial,
  ShaderMaterial,
  type Texture,
  Vector2,
  IcosahedronGeometry,
  Vector3,
  type IUniform,
} from 'three';
import { Drops } from './drops';
import { Pour } from './pour';
import { NOISE, noise } from './glsl';
import type { Pot } from './pot';

type Slip = {
  uSlip: IUniform<number>;
  uBlur: IUniform<number>;
  uWetness: IUniform<number>;
  /** Radius of whatever stands on the wheel. */
  uFoot: IUniform<number>;
};

/**
 * Splashes on an upright wall: drops thrown out by the wheel. Each one is round where it hit and has
 * run down a little if it was heavy. `p` is along the wall and up it, in cells.
 */
const SPLASH = /* glsl */ `
float dome_ = 0., tone_ = 0.; vec2 tilt_ = vec2(0.);
float splash(vec2 p, float big, float seed){
  vec2 c = floor(p), f = fract(p); float d = 0.;
  for (int y = 0; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 q = c + vec2(x, y); float a = h31(vec3(q, seed)), b = h31(vec3(q, seed + 7.)), k = h31(vec3(q, seed + 13.));
    float r = big * (.10 + .34 * k * k * k); vec2 o = vec2(x, y) + vec2(.5 + (a - .5) * .7, .5 + (b - .5) * .7) - f;
    float run = step(.55, k) * k * .9; float along = clamp(o.y, 0., run);
    float w = r * mix(1., .34, smoothstep(0., .25, along));
    float hit = 1. - smoothstep(w * .82, w, length(vec2(o.x, o.y - along)));
    float bead = 1. - smoothstep(r * .5, r * .62, length(vec2(o.x, o.y - run)));
    float on = step(.42, a) * max(hit, bead * step(.55, k)), l = min(length(vec2(o.x, o.y - along)) / w, k > .55 ? length(vec2(o.x, o.y - run)) / (r * .62) : 9.);
    /* a drop has a belly: thick in the middle, and the heavy ones are still wet */
    if (on > d) {
      dome_ = sqrt(max(0., 1. - l * l)); tone_ = k;
      vec2 lean = vec2(o.x, o.y - along) / w, tail = vec2(o.x, o.y - run) / (r * .62);
      tilt_ = -(k > .55 && length(tail) < length(lean) ? tail : lean) * on;
    }
    d = max(d, on);
  }
  return d;
}`;

/** Bare material plus the grey slip that ends up on everything near a wheel. */
function splashed(
  m: MeshPhysicalMaterial,
  u: Slip,
  key: string,
  amount: string,
): MeshPhysicalMaterial {
  m.customProgramCacheKey = () => `slip-${key}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, noise);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO, vRound, vUp;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvO = position; vRound = normalMatrix * vec3(-position.z, 0., position.x) / max(length(position.xz), 1e-4); vUp = normalMatrix * vec3(0., 1., 0.);',
      );
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vO, vRound, vUp; uniform float uSlip, uBlur, uWetness, uFoot;\n${NOISE}\n${SPLASH}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float rad = length(vO.xz); vec2 dir = vO.xz / max(rad, 1e-4); float an = atan(vO.z, vO.x);
        float n1 = fbm(vec3(vO.x * 38., vO.y * 60., vO.z * 38.)), n2 = fbm(vec3(rad * 260., dir * 1.6));
        float nn = mix(n1, n2, uBlur * .8);
        float slip = clamp(${amount}, 0., 1.) * uSlip;
        /* drops hang on walls only, and drown where the pool begins */
        float wall_ = 1. - smoothstep(.35, .6, abs(dot(normalize(vNormal), normalize(vUp)))); wall_ *= ${key === 'head' ? 'step(vO.y, -.003)' : 'step(rad, .2415) * smoothstep(-.074, -.070, vO.y)'};
        dome_ *= wall_; tilt_ *= wall_;
        vec3 mud = mix(vec3(.50, .43, .345), vec3(.345, .275, .205), clamp(uWetness * (.55 + .6 * n2), 0., 1.));
        mud *= .95 + .05 * sin(rad * 1500. + n2 * 4.); mud *= mix(1., mix(1.38, 1., tone_) * (.80 + .30 * dome_), step(1e-4, dome_)); diffuseColor.rgb = mix(diffuseColor.rgb, mud * (.86 + .28 * n2), slip);
        /* the pot keeps the light off the wheel right beside it, and stands in its own slurry */
        float beside = max(0., rad - uFoot) + step(vO.y, -.004);
        diffuseColor.rgb *= 1. - ${key === 'head' ? '.72' : '0.'} * exp(-beside / .0045) - ${key === 'head' ? '.26' : '0.'} * exp(-beside / .02);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        'float roughnessFactor = mix(roughness, mix(.8, .26 + .3 * n1, uWetness), slip);',
      )
      .replace(
        '#include <metalnessmap_fragment>',
        'float metalnessFactor = metalness * (1. - slip);',
      )
      .replace(
        '#include <normal_fragment_maps>',
        /* glsl */ `{ float e = .0006; float k = slip * (1. - uBlur * .6);
          float gx = fbm((vO + vec3(e, 0., 0.)) * 90.) - fbm((vO - vec3(e, 0., 0.)) * 90.), gz = fbm((vO + vec3(0., 0., e)) * 90.) - fbm((vO - vec3(0., 0., e)) * 90.);
          normal = normalize(normal - (viewMatrix * vec4(gx, 0., gz, 0.)).xyz * k * 1.1);
          /* a drop is a lens of clay, and the pool ends in a thick soft lip */
          normal = normalize(normal + (vRound * tilt_.x + vUp * tilt_.y) * .85 * step(1e-4, dome_) + vUp * slip * (1. - slip) * 2.6 * step(vO.y, -.004) * step(dome_, 1e-4)); }`,
      )
      .replace(
        '#include <aomap_fragment>',
        // The slip in the pan throws light back up at the underside of everything above it.
        `#include <aomap_fragment>
        reflectedLight.indirectDiffuse += diffuseColor.rgb * (1. - metalnessFactor) * vec3(.34, .29, .23) * ${key === 'head' ? '(1. - smoothstep(-.012, -.001, vO.y))' : '0.'};`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(.115, .10, .085) * uSlip * smoothstep(-.004, -.012, vO.y); material.clearcoat = slip * uWetness * .8; material.clearcoatRoughness = .16;',
      );
  };
  return m;
}

/** A sea sponge: holes inside holes, dark all the way down, and grey slip soaked into one side. */
function porous(m: MeshPhysicalMaterial): MeshPhysicalMaterial {
  m.customProgramCacheKey = () => 'sponge';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, noise);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vO;\n${NOISE}
        float holes(vec3 p){
          return smoothstep(.56, .74, vnoise(p * 210.)) + .8 * smoothstep(.58, .74, vnoise(p * 470. + 9.)) + .4 * smoothstep(.55, .75, vnoise(p * 1050. + 4.));
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float hole = min(1., holes(vO)); diffuseColor.rgb *= mix(vec3(1.06), vec3(.17, .11, .06), hole);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36, .29, .22) * (1. - .7 * hole), smoothstep(.45, .7, fbm(vO * 40.) + vO.x * 6.));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `{ float e = .0007; vec3 k = vec3(holes(vO + vec3(e, 0., 0.)), holes(vO + vec3(0., e, 0.)), holes(vO + vec3(0., 0., e))) - holes(vO);
          normal = normalize(normal + (viewMatrix * vec4(k, 0.)).xyz * .55); }`,
      );
  };
  return m;
}

const lathe = (p: [number, number][], seg: number) =>
  new LatheGeometry(p.map(([r, y]) => new Vector2(r, y)).reverse(), seg);

const NOON = new Color(0xf4f8ff);
const DUSK = new Color(0xffb27a);
const SUN = new Vector3(-0.95, 0.95, 0.62);
const FAR = SUN.length();
const AZIMUTH = Math.atan2(SUN.x, SUN.z);
const HIGH = Math.asin(SUN.y / FAR);
const LOW = 0.27;
/** The hour, as a share of the day, at which every still picture here is lit. */
const REST = 0.24;

/** The potter's corner: wheel head, splash pan, sponge, and a clean table for finished pieces. */
export class Room {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(26, 1, 0.05, 6);
  readonly drops = new Drops();
  readonly pour = new Pour();
  private readonly wheel = new Group();
  private readonly head: Mesh;
  private readonly slip: Slip = {
    uSlip: { value: 1 },
    uBlur: { value: 0 },
    uWetness: { value: 1 },
    uFoot: { value: 0.05 },
  };
  private readonly table: Mesh;
  private readonly contact: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly sun: DirectionalLight;

  constructor(env: Texture, phone: boolean) {
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.62;
    const sun = new DirectionalLight(NOON, 2.5);
    sun.position.copy(SUN);
    sun.target.position.set(0, 0.07, 0);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(phone ? 768 : 1536);
    sun.shadow.radius = 3.4;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.0012;
    Object.assign(sun.shadow.camera, {
      left: -0.42,
      right: 0.42,
      top: 0.36,
      bottom: -0.3,
      near: 0.4,
      far: 2.4,
    });
    this.scene.add(sun, sun.target);
    this.sun = sun;

    const metal = new MeshPhysicalMaterial({
      color: new Color('#b9bab6'),
      metalness: 1,
      roughness: 0.34,
      clearcoat: 0.5,
    });
    const rings: [number, number][] = [[0, 0]];
    for (let r = 0.03; r < 0.14; r += 0.0225)
      rings.push([r - 0.0009, 0], [r, -0.0009], [r + 0.0009, 0]);
    rings.push(
      [0.1515, 0],
      [0.1535, -0.0018],
      [0.1535, -0.0185],
      [0.1515, -0.0205],
      [0.13, -0.0205],
      [0.06, -0.034],
      [0.05, -0.12],
    );
    this.head = new Mesh(
      lathe(rings, phone ? 96 : 160),
      splashed(
        metal,
        this.slip,
        'head',
        'smoothstep(-.0006, -.0001, vO.y + .0012 * step(rad, .149)) * smoothstep(.150, .128, rad + (n2 - .5) * .052 + (nn - .5) * .012) * (.9 + .1 * n2) + smoothstep(-.0035, -.006, vO.y) * max(smoothstep(.40, .56, fbm(vec3(vO.x * 30., vO.y * 26., vO.z * 30.)) + smoothstep(-.012, -.004, vO.y) * .22) * .92, splash(vec2(an * 26., vO.y * 95.), 1.2, 3.))',
      ),
    );
    this.head.receiveShadow = this.head.castShadow = true;
    this.wheel.add(this.head);
    const enamel = new MeshPhysicalMaterial({
      color: new Color('#24473b'),
      roughness: 0.32,
      clearcoat: 0.6,
    });
    const pan = new Mesh(
      lathe(
        [
          [0.044, -0.11],
          [0.18, -0.116],
          [0.218, -0.113],
          [0.227, -0.104],
          [0.231, -0.064],
          [0.234, -0.036],
          [0.238, -0.031],
          [0.244, -0.031],
          [0.247, -0.036],
          [0.2435, -0.066],
          [0.239, -0.108],
          [0.231, -0.122],
          [0.18, -0.126],
        ],
        phone ? 96 : 160,
      ),
      splashed(
        enamel,
        this.slip,
        'pan',
        'max(splash(vec2(an * 22., vO.y * 58.), 1., 1.), splash(vec2(an * 61., vO.y * 150.), 1.15, 5.)) * smoothstep(-.034, -.046, vO.y) * step(rad, .2425) + smoothstep(-.0715, -.0765, vO.y + (n1 - .5) * .030 + .004 * sin(an * 3. + 1.)) * step(rad, .2385)',
      ),
    );
    pan.receiveShadow = pan.castShadow = true;
    this.wheel.add(pan);
    const sponge = new Mesh(
      spongeGeometry(),
      porous(new MeshPhysicalMaterial({ color: new Color('#c9a062'), roughness: 0.9 })),
    );
    sponge.position.set(0.186, -0.082, 0.085);
    sponge.scale.set(1.15, 0.72, 0.9);
    sponge.rotation.set(0.1, 0.6, 0.15);
    sponge.castShadow = sponge.receiveShadow = true;
    this.wheel.add(sponge);
    this.scene.add(this.wheel, this.drops.mesh, this.pour.mesh);

    this.table = new Mesh(
      new CircleGeometry(3, 48),
      new ShadowMaterial({ color: 0x14231c, opacity: 0.3 }),
    );
    this.table.rotation.x = -Math.PI / 2;
    this.table.receiveShadow = true;
    this.table.visible = false;
    this.scene.add(this.table);
    this.contact = new Mesh(
      new PlaneGeometry(1, 1),
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uR: { value: 0.05 } },
        vertexShader:
          'varying vec2 vP; void main(){ vP = position.xy * .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy * .5, 0., 1.); }',
        fragmentShader:
          'varying vec2 vP; uniform float uR; void main(){ float d = max(0., length(vP) - uR); gl_FragColor = vec4(.03, .05, .04, .62 * exp(-d / .010) + .26 * exp(-d / .045)); }',
      }),
    );
    this.contact.rotation.x = -Math.PI / 2;
    this.contact.position.y = 0.0004;
    this.contact.visible = false;
    this.scene.add(this.contact);
  }

  foot(r: number): void {
    this.slip.uFoot.value = r;
  }

  /** The wheel, or the clean table the pot is glazed on. */
  set(mode: 'wheel' | 'table', pot: Pot): void {
    const floor = pot.u.uFloor.value;
    if (mode === 'table') floor.set(0.36, 0.46, 0.39);
    else floor.set(0.2, 0.165, 0.13);
    this.wheel.visible = mode === 'wheel';
    this.contact.visible = this.table.visible = mode === 'table';
    const r = this.contact.material.uniforms['uR'];
    if (r) r.value = pot.foot;
  }

  spin(turn: number, blur: number, wet: number): void {
    this.head.rotation.y = -turn;
    this.slip.uBlur.value = blur;
    this.slip.uWetness.value = wet;
  }

  /**
   * The sun of the `days`-th day in the window. At the start and at the end it stands where it always
   * does; between them it goes over the pot again and again and drags the shadow round like a sundial.
   * Returns how much of a night it is.
   */
  day(days: number): number {
    const away = Math.min(1, days / 0.3, Math.max(0, (7 - days) / 0.3));
    const p = (days + REST) % 1;
    const high = Math.sin(Math.PI * p);
    const turn = AZIMUTH + (p - REST) * 2.7;
    const rise = LOW + (HIGH - LOW) * (high / Math.sin(Math.PI * REST));
    this.sun.position.set(
      Math.sin(turn) * Math.cos(rise) * FAR,
      Math.sin(rise) * FAR,
      Math.cos(turn) * Math.cos(rise) * FAR,
    );
    const night = 1 - Math.min(1, p / 0.13, (1 - p) / 0.13);
    this.sun.intensity = 2.5 * (1 - 0.92 * night);
    this.sun.color.copy(NOON).lerp(DUSK, away * (1 - high) ** 1.5);
    this.scene.environmentIntensity = 0.62 * (1 - 0.2 * night);
    return night;
  }
}

function spongeGeometry(): IcosahedronGeometry {
  const g = new IcosahedronGeometry(0.034, 12);
  const p = g.getAttribute('position');
  const v = new Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const pore = Math.sin(v.x * 420 + 1) * Math.sin(v.y * 390) * Math.sin(v.z * 440 + 2);
    v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 90) * Math.cos(v.z * 70) - 0.09 * Math.max(0, pore));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}
