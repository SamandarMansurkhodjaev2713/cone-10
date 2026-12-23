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
import { NOISE } from './glsl';
import type { Pot } from './pot';

type Slip = { uSlip: IUniform<number>; uBlur: IUniform<number>; uWetness: IUniform<number> };

/** Bare material plus the grey slip that ends up on everything near a wheel. */
function splashed(
  m: MeshPhysicalMaterial,
  u: Slip,
  key: string,
  amount: string,
): MeshPhysicalMaterial {
  m.customProgramCacheKey = () => `slip-${key}`;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vO;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = position;');
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>\nvarying vec3 vO; uniform float uSlip, uBlur, uWetness;\n${NOISE}`,
      )
      .replace(
        '#include <color_fragment>',
        /* glsl */ `#include <color_fragment>
        float rad = length(vO.xz); vec2 dir = vO.xz / max(rad, 1e-4); float an = atan(vO.z, vO.x);
        float n1 = fbm(vec3(vO.x * 38., vO.y * 60., vO.z * 38.)), n2 = fbm(vec3(rad * 260., dir * 1.6));
        float nn = mix(n1, n2, uBlur * .8);
        float slip = clamp(${amount}, 0., 1.) * uSlip;
        vec3 mud = mix(vec3(.50, .43, .345), vec3(.345, .275, .205), clamp(uWetness * (.55 + .6 * n2), 0., 1.));
        diffuseColor.rgb = mix(diffuseColor.rgb, mud * (.86 + .28 * n2), slip);`,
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
          normal = normalize(normal - (viewMatrix * vec4(gx, 0., gz, 0.)).xyz * k * 1.1); }`,
      )
      .replace(
        '#include <lights_physical_fragment>',
        '#include <lights_physical_fragment>\nmaterial.clearcoat = slip * uWetness * .8; material.clearcoatRoughness = .16;',
      );
  };
  return m;
}

const lathe = (p: [number, number][], seg: number) =>
  new LatheGeometry(p.map(([r, y]) => new Vector2(r, y)).reverse(), seg);

/** The potter's corner: wheel head, splash pan, sponge, and a clean table for finished pieces. */
export class Room {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(26, 1, 0.05, 6);
  private readonly wheel = new Group();
  private readonly head: Mesh;
  private readonly slip: Slip = {
    uSlip: { value: 1 },
    uBlur: { value: 0 },
    uWetness: { value: 1 },
  };
  private readonly table: Mesh;
  private readonly contact: Mesh<PlaneGeometry, ShaderMaterial>[] = [];
  private readonly sun: DirectionalLight;

  constructor(env: Texture, phone: boolean) {
    this.scene.environment = env;
    this.scene.environmentIntensity = 0.62;
    const sun = new DirectionalLight(0xf4f8ff, 2.5);
    sun.position.set(-0.95, 0.95, 0.62);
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
        '(smoothstep(.40, .66, n2 + smoothstep(.17, .06, rad) * .42) * .95 + smoothstep(.62, .67, mix(n1, .5, uBlur)) * .7) * step(-.004, vO.y) + step(vO.y, -.004) * smoothstep(.45, .6, n1) * .8',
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
          [0.055, -0.112],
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
        'smoothstep(.80, .84, vnoise(vO * vec3(150., 105., 150.) + 3.)) * .9 + smoothstep(.74, .79, vnoise(vO * vec3(62., 26., 62.))) * .85 + smoothstep(-.070, -.108, vO.y + n1 * .03) * step(rad, .2385)',
      ),
    );
    pan.receiveShadow = pan.castShadow = true;
    this.wheel.add(pan);
    const sponge = new Mesh(
      spongeGeometry(),
      new MeshPhysicalMaterial({ color: new Color('#c9a75f'), roughness: 0.95 }),
    );
    sponge.position.set(0.186, -0.082, 0.085);
    sponge.scale.set(1.15, 0.72, 0.9);
    sponge.rotation.set(0.1, 0.6, 0.15);
    sponge.castShadow = sponge.receiveShadow = true;
    this.wheel.add(sponge);
    this.scene.add(this.wheel);

    this.table = new Mesh(
      new CircleGeometry(3, 48),
      new ShadowMaterial({ color: 0x14231c, opacity: 0.3 }),
    );
    this.table.rotation.x = -Math.PI / 2;
    this.table.receiveShadow = true;
    this.table.visible = false;
    this.scene.add(this.table);
    for (let i = 0; i < 3; i++) {
      const c = new Mesh(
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
      c.rotation.x = -Math.PI / 2;
      c.position.y = 0.0004;
      c.visible = false;
      this.contact.push(c);
      this.scene.add(c);
    }
  }

  /** The wheel, or the clean table with one or three pieces on it. */
  set(mode: 'wheel' | 'table', pots: Pot[]): void {
    this.wheel.visible = mode === 'wheel';
    this.table.visible = mode === 'table';
    this.contact.forEach((c, i) => {
      const p = pots[i];
      c.visible = mode === 'table' && !!p && p.root.visible;
      if (!p) return;
      c.position.x = p.root.position.x;
      c.position.z = p.root.position.z;
      const r = c.material.uniforms['uR'];
      if (r) r.value = p.foot * p.root.scale.x;
    });
  }

  spin(turn: number, blur: number, wet: number): void {
    this.head.rotation.y = -turn;
    this.slip.uBlur.value = blur;
    this.slip.uWetness.value = wet;
  }

  light(power: number): void {
    this.sun.intensity = 2.5 * power;
    this.scene.environmentIntensity = 0.62 * power;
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
