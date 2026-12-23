import {
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  Scene,
  type Texture,
  Vector3,
  type IUniform,
  type MeshPhysicalMaterial,
  type WebGLRenderer,
} from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { columnOf, type Firing, isBack, PLACES, shelfOf } from '../state/calendar';
import { FORMS, GLAZES, type Kind } from '../state/forms';
import { ceramic, type CeramicUniforms, ceramicUniforms, latheGeometry } from './ceramic';
import { throwForm } from './clay';
import { HEAT, NOISE } from './glsl';
import { makePath, writePath } from './path';

interface Part {
  name: string;
  material: string;
  at: [number, number, number];
  vertices: number;
  indices: number;
  stride: number;
  v: [number, number];
  i: [number, number];
}

interface Paint {
  colour: string;
  rough: number;
  metal?: number;
  /** How far this material lags behind the air of the kiln, degrees. */
  offset: number;
}
const BRICK: Paint = { colour: '#d5b995', rough: 0.9, offset: 0 };
const PAINT: Record<string, Paint> = {
  brick: BRICK,
  mortar: { colour: '#8a7a66', rough: 0.95, offset: 30 },
  steel: { colour: '#33383a', rough: 0.42, metal: 0.8, offset: -900 },
  shelf: { colour: '#c2bbae', rough: 0.85, offset: -78 },
  prop: { colour: '#c9b89c', rough: 0.9, offset: -66 },
  pad: { colour: '#b0946f', rough: 0.9, offset: -96 },
  cone: { colour: '#e9e0cc', rough: 0.8, offset: -118 },
  tile: { colour: '#7fb79c', rough: 0.4, offset: -40 },
};

export const placeAt = (id: number): Vector3 =>
  new Vector3(
    (columnOf(id) - 3) * 0.152,
    0.13 + (shelfOf(id) - 1) * 0.4,
    isBack(id) ? -0.6 : -0.32,
  );

/** How much a piece shrinks to share a shelf with six others. */
export const fit = (belly: number, height: number) => Math.min(1, 0.071 / belly, 0.235 / height);

export class Kiln {
  readonly scene = new Scene();
  readonly camera = new PerspectiveCamera(30, 1, 0.02, 9);
  readonly heat: IUniform<number> = { value: 20 };
  readonly time: IUniform<number> = { value: 0 };
  readonly door = new Group();
  private plug: Mesh | null = null;
  private readonly cones: { mesh: Mesh; bend: IUniform<number> }[] = [];
  private readonly guests: {
    mesh: InstancedMesh;
    material: MeshPhysicalMaterial;
    u: CeramicUniforms;
    kind: Kind;
    height: number;
    belly: number;
  }[] = [];
  private readonly seats: { mesh: InstancedMesh; slot: number; matrix: Matrix4; id: number }[] = [];
  private readonly tiles: InstancedMesh;
  private readonly sun = new DirectionalLight(0xf3f7ff, 3.1);
  /** 1 while the door is closed: no daylight gets in, some glow gets out. */
  private readonly shut: IUniform<number> = { value: 0 };
  private nearProp = 0;
  private hidden = -1;
  /** The front middle prop dissolves while the lens is closer than it is. */
  private readonly prop: IUniform<number> = { value: 0 };

  constructor(
    env: Texture,
    private readonly phone: boolean,
  ) {
    this.scene.environment = env;
    this.sun.position.set(-0.75, 1.75, 2.3);
    this.sun.target.position.set(0.05, 0.5, -0.4);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(phone ? 1024 : 2048);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.004;
    this.sun.shadow.radius = 4;
    Object.assign(this.sun.shadow.camera, {
      left: -1.25,
      right: 1.25,
      top: 1.15,
      bottom: -1.05,
      near: 0.6,
      far: 4.4,
    });
    this.scene.add(this.sun, this.sun.target, this.door);
    this.tiles = new InstancedMesh(
      new CylinderGeometry(0.049, 0.051, 0.005, 40),
      this.paint('tile', 'in'),
      PLACES,
    );
    this.tiles.receiveShadow = true;
    this.scene.add(this.tiles);
  }

  async load(url: string): Promise<void> {
    const [file] = await Promise.all([
      fetch(url).then((r) => r.arrayBuffer()),
      MeshoptDecoder.ready,
    ]);
    const size = new Uint32Array(file, 0, 1)[0] ?? 0;
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as {
      range: number;
      parts: Part[];
    };
    const body = new Uint8Array(file, 4 + size);
    for (const part of head.parts) this.add(part, body, head.range);
    // The model has no mortar behind the back wall: without it the joints open onto nothing.
    const bed = new PlaneGeometry(1.86, 1.9);
    bed.setAttribute('aTone', new BufferAttribute(new Float32Array(16).fill(0.8), 4));
    const mortar = new Mesh(bed, this.paint('mortar', 'in'));
    mortar.position.set(0, 0.8, -0.9285);
    mortar.receiveShadow = true;
    this.scene.add(mortar);
  }

  private add(part: Part, body: Uint8Array, range: number): void {
    const raw = new Uint8Array(part.vertices * part.stride);
    MeshoptDecoder.decodeVertexBuffer(
      raw,
      part.vertices,
      part.stride,
      body.subarray(part.v[0], part.v[0] + part.v[1]),
    );
    const index = new Uint8Array(part.indices * 4);
    MeshoptDecoder.decodeIndexBuffer(
      index,
      part.indices,
      4,
      body.subarray(part.i[0], part.i[0] + part.i[1]),
    );
    const short = new Int16Array(raw.buffer);
    const small = new Int8Array(raw.buffer);
    const pos = new Int16Array(part.vertices * 4);
    const nor = new Int8Array(part.vertices * 4);
    const tone = new Uint8Array(part.vertices * 4);
    const bent = part.stride > 16 ? new Float32Array(part.vertices * 3) : null;
    for (let i = 0; i < part.vertices; i++) {
      const b = i * part.stride;
      for (let k = 0; k < 3; k++) {
        pos[i * 4 + k] = short[b / 2 + k] ?? 0;
        nor[i * 4 + k] = small[b + 8 + k] ?? 0;
        // Morph targets in glTF are offsets, so the bent cone is the straight one plus this.
        if (bent) bent[i * 3 + k] = ((short[b / 2 + k] ?? 0) + (short[b / 2 + 8 + k] ?? 0)) / 32767;
      }
      tone.set(raw.subarray(b + 12, b + 16), i * 4);
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 4, true));
    g.setAttribute('normal', new BufferAttribute(nor, 4, true));
    g.setAttribute('aTone', new BufferAttribute(tone, 4, true));
    g.setIndex(new BufferAttribute(new Uint32Array(index.buffer), 1));
    const bend: IUniform<number> = { value: 0 };
    if (bent) {
      const target = new BufferGeometry();
      target.setAttribute('position', new BufferAttribute(bent, 3));
      target.setIndex(g.index);
      target.computeVertexNormals();
      g.setAttribute('aBent', target.getAttribute('position'));
      g.setAttribute('aBentN', target.getAttribute('normal'));
    }
    const where =
      part.name.startsWith('door') || part.name === 'plug'
        ? 'door'
        : part.name === 'face'
          ? 'face'
          : 'in';
    const mesh = new Mesh(g, this.paint(part.material, where, bent ? bend : undefined));
    mesh.scale.setScalar(range);
    mesh.castShadow = part.name !== 'mortar' && part.name !== 'walls' && part.name !== 'burners';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    if (where === 'door') {
      if (part.name === 'door') this.door.position.set(...part.at);
      else mesh.position.set(...part.at);
      if (part.name === 'plug') this.plug = mesh;
      this.door.add(mesh);
    } else {
      mesh.position.set(...part.at);
      this.scene.add(mesh);
    }
    if (bent) this.cones.push({ mesh, bend });
  }

  private paint(
    name: string,
    where: 'in' | 'face' | 'door',
    bend?: IUniform<number>,
  ): MeshStandardMaterial {
    const p = PAINT[name] ?? BRICK;
    const m = new MeshStandardMaterial({
      color: new Color(p.colour),
      roughness: p.rough,
      metalness: p.metal ?? 0,
    });
    const tile = name === 'tile';
    const prop = name === 'prop';
    m.customProgramCacheKey = () =>
      `kiln-${where}-${bend ? 'bend' : tile ? 'tile' : prop ? 'prop' : 'still'}`;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uHeat: this.heat,
        uTime: this.time,
        uOffset: { value: p.offset },
        uBend: bend ?? { value: 0 },
        uProp: this.prop,
        uShut: this.shut,
      });
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${tile ? '' : 'attribute vec4 aTone;'} varying vec4 vTone; varying vec3 vW, vL; ${bend ? 'attribute vec3 aBent, aBentN; uniform float uBend;' : ''}`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>\nvTone = ${tile ? 'vec4(.9, .9, .9, 1.)' : 'aTone * vec4(1.1, 1.1, 1.1, 1.)'};${bend ? 'objectNormal = normalize(mix(objectNormal, aBentN, uBend));' : ''}`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n${bend ? 'transformed = mix(transformed, aBent, uBend);' : ''}
          vec4 own = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
          own = instanceMatrix * own;
          #endif
          vL = own.xyz * ${tile ? '1.' : '2.4'}; vW = (modelMatrix * own).xyz;`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec4 vTone; varying vec3 vW, vL; uniform float uHeat, uTime, uOffset, uProp, uShut;\n${NOISE}\n${HEAT}`,
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          ${prop ? 'if (abs(vW.x) < .06 && vW.z > -.3 && h31(vec3(gl_FragCoord.xy, 1.)) < uProp) discard;' : ''}
          float sand = fbm(vL * 190.), stain = fbm(vL * 7.);
          diffuseColor.rgb *= vTone.rgb * (.80 + .34 * sand) * mix(vec3(1.04, 1., .95), vec3(.82, .80, .80), smoothstep(.35, .85, stain));
          float pit = smoothstep(.74, .92, vnoise(vL * 560.)); diffuseColor.rgb *= 1. - .24 * pit;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          /* glsl */ `{ vec3 q = vL * 210.; float e = .35; vec3 gr = vec3(vnoise(q + vec3(e,0.,0.)) - vnoise(q - vec3(e,0.,0.)), vnoise(q + vec3(0.,e,0.)) - vnoise(q - vec3(0.,e,0.)), vnoise(q + vec3(0.,0.,e)) - vnoise(q - vec3(0.,0.,e)));
          normal = normalize(normal - (viewMatrix * vec4(gr, 0.)).xyz * .15); }`,
        )
        .replace(
          '#include <aomap_fragment>',
          /* glsl */ `{ float ao = mix(vTone.a, 1., .06); float deep = ${where === 'in' ? 'smoothstep(.05, -.85, vW.z)' : '0.'};
          reflectedLight.indirectDiffuse *= mix(.30, 1., ao) * mix(1., .72, deep) * (1. - uShut * ${where === 'in' ? '1.' : '0.'}); reflectedLight.indirectSpecular *= ao * mix(1., .4, deep) * .5 * (1. - uShut * ${where === 'in' ? '1.' : '0.'});
          reflectedLight.directDiffuse *= mix(.55, 1., ao); }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `{
          float inside = ${where === 'in' ? 'smoothstep(.10, -.14, vW.z)' : where === 'face' ? 'smoothstep(.09, .0, vW.z) * .72' : 'smoothstep(.035, -.058, vL.z)'};
          float side = smoothstep(.42, .80, abs(vW.x));
          float lick = fbm(vec3(vW.x * 3., vW.y * 4.2 - uTime * 2.6, vW.z * 5. + uTime * .3));
          float flame = side * smoothstep(1.5, .0, vW.y) + smoothstep(1.02, 1.42, vW.y) * .8;
          float wide = mix(1., 1.55, smoothstep(950., 1285., uHeat)); /* the lens stops down, so small differences show */
          float t = 20. + (uHeat - 20.) * mix(.24, 1., inside);
          t += step(300., uHeat) * inside * (uOffset * wide - inverseTransformDirection(normal, viewMatrix).z * (uOffset < -90. ? 110. : 34.) * wide + (1. - vTone.a) * 62. + (vTone.g - .9) * 230. + flame * (lick - .30) * 150. + (sand - .5) * 26. - (1. - side) * 26.);
          totalEmissiveRadiance += heat(t) * (.86 + .30 * (1. - vTone.a)) * smoothstep(.0, .25, inside + .02);
          ${where === 'door' ? 'vec2 q = (vL.xy - vec2(.887, .989)) * vec2(.8, 1.); totalEmissiveRadiance += diffuseColor.rgb * heat(uHeat + 120.) * uShut * (.75 * exp(-length(q) / .040) + .16 * exp(-length(q) / .15));' : ''}
          }`,
        );
    };
    return m;
  }

  /** Thirty-one other people's pots, drawn in eight batches. */
  seat(f: Firing, mine: number): void {
    if (this.guests.length === 0) {
      const g = latheGeometry(this.phone ? 40 : 64, this.phone ? 4 : 3);
      const shared = ceramicUniforms(makePath());
      for (const form of FORMS) {
        const path = makePath();
        writePath(throwForm(form), path);
        const u = { ...shared, uLine: { value: path.line }, uSkin: { value: path.skin } };
        const geometry = g.clone();
        geometry.setAttribute(
          'aLook',
          new InstancedBufferAttribute(new Float32Array(PLACES * 4), 4),
        );
        const material = ceramic(u, { many: true });
        material.envMap = this.scene.environment;
        const mesh = new InstancedMesh(geometry, material, PLACES);
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        this.scene.add(mesh);
        this.guests.push({
          mesh,
          material,
          u,
          kind: form.id,
          height: path.height,
          belly: path.belly,
        });
      }
    }
    this.seats.length = 0;
    const m = new Matrix4();
    for (const guest of this.guests) {
      let n = 0;
      const look = guest.mesh.geometry.getAttribute('aLook');
      f.load.forEach((who, id) => {
        if (!who || who.kind !== guest.kind || id === mine) return;
        const k = fit(guest.belly, guest.height) * (0.93 + 0.07 * Math.sin(id * 7.7));
        const at = placeAt(id).add(
          new Vector3(Math.sin(id * 3.1) * 0.006, 0.0005, Math.cos(id * 5.3) * 0.009 - 0.004),
        );
        m.compose(
          at,
          new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), id * 2.1),
          new Vector3(k, k, k),
        );
        guest.mesh.setMatrixAt(n, m);
        look.setXYZW(
          n,
          GLAZES.indexOf(who.glaze),
          who.seed,
          id >= 28 ? 0.8 : 0.25,
          columnOf(id) % 6 === 0 ? 0.7 : 0.25,
        );
        this.seats.push({ mesh: guest.mesh, slot: n, matrix: m.clone(), id });
        n++;
      });
      guest.mesh.count = n;
      guest.mesh.instanceMatrix.needsUpdate = true;
      look.needsUpdate = true;
    }
    this.hidden = -1;
    this.mark(f, mine, -1);
  }

  /** Free places carry a small glazed tile, the way potters mark a shelf. */
  mark(f: Firing, mine: number, hover: number): void {
    const m = new Matrix4();
    const c = new Color();
    let n = 0;
    for (let id = 0; id < PLACES; id++) {
      if (f.load[id] || id === mine) continue;
      const at = placeAt(id);
      const k = id === hover ? 1.16 : 1;
      m.makeScale(k, k, k).setPosition(at.x, at.y + 0.0025, at.z);
      this.tiles.setMatrixAt(n, m);
      this.tiles.setColorAt(n, c.set(id === hover ? '#ffffff' : '#d8d8d8'));
      n++;
    }
    this.tiles.count = n;
    this.tiles.instanceMatrix.needsUpdate = true;
    if (this.tiles.instanceColor) this.tiles.instanceColor.needsUpdate = true;
  }

  showTiles(k: number): void {
    this.tiles.visible = k > 0.01;
  }

  /** Steps aside whatever stands between the lens and a piece on the back row. */
  clear(mine: number, amount: number): void {
    this.nearProp = Math.abs(columnOf(mine) - 3) < 2 ? amount * 1.01 : 0;
    const key = isBack(mine) ? Math.round(amount * 100) : 0;
    if (key === this.hidden) return;
    this.hidden = key;
    const m = new Matrix4();
    for (const s of this.seats) {
      if (
        isBack(s.id) ||
        shelfOf(s.id) !== shelfOf(mine) ||
        Math.abs(columnOf(s.id) - columnOf(mine)) > 2
      )
        continue;
      m.copy(s.matrix);
      const side = Math.sign(columnOf(s.id) - columnOf(mine)) || (columnOf(mine) > 3 ? -1 : 1);
      m.elements[12] += side * (key / 100) * 0.34;
      s.mesh.setMatrixAt(s.slot, m);
      s.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** Compiles everything off the clock, so the first look into the kiln does not stall the scroll. */
  warm(renderer: WebGLRenderer): Promise<unknown> {
    return renderer.compileAsync(this.scene, this.camera);
  }

  update(o: {
    heat: number;
    day: number;
    open: number;
    plug: number;
    fired: number;
    glazed: number;
    time: number;
  }): void {
    this.heat.value = o.heat;
    this.time.value = o.time;
    this.sun.intensity = 3.4 * o.day;
    this.scene.environmentIntensity = 1.05 * o.day;
    this.door.rotation.y = -o.open * 1.92;
    this.shut.value = 1 - Math.min(1, o.open * 5);
    this.prop.value = o.plug > 0.5 ? 1.01 : this.nearProp;
    if (this.plug) this.plug.visible = o.plug < 0.5;
    for (const g of this.guests) g.material.envMapIntensity = this.indoors;
    const u = this.guests[0]?.u;
    if (u) {
      u.uHeat.value = o.heat;
      u.uFired.value = o.fired;
      u.uGlazed.value = o.glazed;
      u.uWet.value = 0.12 * (1 - Math.min(1, o.fired));
    }
    // Cone 9 goes down at 1260, 10 at 1285, 11 has only begun to lean when the burners are shut.
    const fall = (a: number, b: number) => {
      const t = Math.min(1, Math.max(0, (this.peak(o.heat) - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const bends = [fall(1222, 1262), fall(1256, 1292), fall(1280, 1325)];
    this.cones.forEach((c, i) => (c.bend.value = bends[i] ?? 0));
  }

  /** Cones remember the hottest moment; they never stand up again. `after` is set by the journey. */
  after = false;
  /** Daylight that reaches the shelves. */
  get indoors(): number {
    return this.scene.environmentIntensity * (1 - this.shut.value);
  }
  private peak(t: number): number {
    return this.after ? 1287 : t;
  }
}
