import {
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  ImageBitmapLoader,
  InstancedBufferAttribute,
  InstancedMesh,
  LinearMipmapLinearFilter,
  Matrix4,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  Scene,
  SRGBColorSpace,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  type IUniform,
  type MeshPhysicalMaterial,
} from 'three';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { columnOf, type Firing, isBack, PLACES, shelfOf } from '../state/calendar';
import { FORMS, GLAZES, type Kind } from '../state/forms';
import { ceramic, type CeramicUniforms, ceramicUniforms, latheGeometry } from './ceramic';
import { throwForm } from './clay';
import { BARS, doorDepth, Masonry, TAKE } from './door';
import { besides, blaze, breathe, BURNERS, FIRE, flames } from './flames';
import { HEAT, NOISE, noise } from './glsl';
import { infill } from './infill';
import skinUrl from '../assets/brick-skin.webp';
import skinSmallUrl from '../assets/brick-skin-s.webp';
import highUrl from '../assets/brick-high.webp';
import highSmallUrl from '../assets/brick-high-s.webp';
import { again, breath } from './breath';
import { porch } from './porch';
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
  shelf: { colour: '#cfc9bd', rough: 0.85, offset: -78 },
  prop: { colour: '#c9b89c', rough: 0.9, offset: -66 },
  pad: { colour: '#b0946f', rough: 0.9, offset: -96 },
  cone: { colour: '#e9e0cc', rough: 0.8, offset: -118 },
  tile: { colour: '#7fb79c', rough: 0.4, offset: -40 },
};

/**
 * What stands in front is drawn first, so that the wall behind it is not painted for nothing.
 * The renderer on its own sorts by material, not by depth.
 */
const ORDER: Record<string, number> = {
  door: -6,
  plug: -6,
  door_frame: -5,
  face: -4,
  cone_9: -2,
  cone_10: -2,
  cone_11: -2,
  cone_pad: -2,
  props: -1,
  floor: 1,
  arch: 2,
  walls: 2,
  burners: 3,
  mortar: 3,
};

/**
 * Every face of every brick has its own picture: colour, and how far each point lies below the plane
 * it was pressed flat to. The slope is taken along the picture and carried into the room.
 */
const SKIN = /* glsl */ `
uniform sampler2D uSkinMap, uHighMap; varying vec2 vSkin;
vec3 carved(vec3 n){
  vec2 e = vec2(1. / 1024., 1. / 2048.) * max(1., .7 * length(vec2(dFdx(vSkin.x), dFdy(vSkin.x))) * 1024.);
  vec2 rise = vec2(texture2D(uHighMap, vSkin + vec2(e.x, 0.)).r - texture2D(uHighMap, vSkin - vec2(e.x, 0.)).r, texture2D(uHighMap, vSkin + vec2(0., e.y)).r - texture2D(uHighMap, vSkin - vec2(0., e.y)).r) * .005 / (2. * e);
  vec3 px = dFdx(vW), py = dFdy(vW); vec2 ux = dFdx(vSkin), uy = dFdy(vSkin); float det = ux.x * uy.y - uy.x * ux.y;
  if (abs(det) < 1e-14) return n;
  vec3 T = (px * uy.y - py * ux.y) / det, B = (py * ux.x - px * uy.x) / det;
  return normalize(n - (viewMatrix * vec4(T * rise.x / max(dot(T, T), 1e-8) + B * rise.y / max(dot(B, B), 1e-8), 0.)).xyz * .85);
}
`;

/**
 * A pyrometric cone leaning over, 64 mm tall and set 8 degrees off upright. It softens from the tip:
 * every slice turns a little more than the one below, so it bows like a real one at any moment of the
 * fall, and only touches the pad at the end.
 */
const CONE = /* glsl */ `
void leanOver(inout vec3 p, inout vec3 n){
  const float set_ = .1396; float s = p.y / cos(set_), u = s * 2.4 / .064, across = p.x - sin(set_) * s, ph = set_, x = 0., y = 0.;
  const int N = 14;
  for (int i = 0; i < N; i++) {
    float v = (float(i) + .5) / float(N) * u;
    ph = set_ + uBend * 2.827 * pow(clamp((v - .10) / .62, 0., 1.), 1.25);
    x += sin(ph) * s / float(N); y += cos(ph) * s / float(N);
  }
  float q = set_ + uBend * 2.827 * pow(clamp((u - .10) / .62, 0., 1.), 1.25), d = -(q - set_);
  p = vec3(x + across * cos(q), y - across * sin(q), p.z);
  n = vec3(n.x * cos(d) - n.y * sin(d), n.x * sin(d) + n.y * cos(d), n.z);
}`;

/** The number pressed into one face of the cone at the factory, strokes 0.9 mm wide. `p` is in mm. */
const STAMP = /* glsl */ `
float stroke(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d * clamp(dot(q, d) / dot(d, d), 0., 1.)); }
float figure(vec2 p, float n){
  if (n < .5) return abs(length(vec2(p.x, max(abs(p.y) - 1.7, 0.))) - 1.55);
  if (n < 1.5) return min(stroke(p, vec2(.2, -3.2), vec2(.2, 3.2)), stroke(p, vec2(.2, 3.2), vec2(-1., 2.1)));
  return min(abs(length(p - vec2(0., 1.5)) - 1.6), stroke(p, vec2(1.6, 1.4), vec2(.3, -3.2)));
}
float stamped(vec4 p, float n){
  if (p.w < .9 || p.y > 28.) return 0.;
  vec2 q = vec2(-p.z, p.y - 14.);
  float d = n < 9.5 ? figure(q, 9.) : min(figure(q + vec2(2.3, 0.), 1.), figure(q - vec2(1.7, 0.), n - 10.));
  float w = max(fwidth(q.y), .02); return 1. - smoothstep(.45 - w, .45 + w, d);
}`;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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
  private readonly gas: IUniform<number> = { value: 1 };
  /** How high the big flames stand, 0…1. */
  private readonly fire: IUniform<number> = { value: 0 };
  private readonly aside: IUniform<Vector2> = { value: new Vector2() };
  readonly burn: IUniform<Vector4> = { value: new Vector4() };
  /** 0 when only the glow is left: paint nobody can see is not worked out. */
  readonly lit: IUniform<number> = { value: 1 };
  /** Eight brick faces, colour and height, from art/brick.py. */
  private readonly skin: IUniform<Texture | null> = { value: null };
  private readonly high: IUniform<Texture | null> = { value: null };
  readonly door = new Group();
  /** The floor and the walls before the kiln, seen while the lens stands outside with the door open. */
  readonly porch = new Group();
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
  /** 0 while the door stands, 1 when its last brick lies in the pile. */
  private readonly out: IUniform<number> = { value: 1 };
  /** The light on everybody else's pieces. */
  private readonly others: IUniform<number> = { value: 1 };
  private masonry: Masonry | null = null;
  private notched = -1;
  /** The white wash on the shelves lights every pot from below. */
  readonly floor = new Vector3();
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
    this.scene.add(this.sun, this.sun.target, this.door, this.porch);
    this.tiles = new InstancedMesh(
      new CylinderGeometry(0.049, 0.051, 0.005, 40),
      this.paint('tile', 'in'),
      PLACES,
    );
    this.tiles.receiveShadow = true;
    this.scene.add(
      this.tiles,
      flames(this.burn, this.time),
      blaze(this.fire, this.time, this.aside),
    );
  }

  async load(download: Promise<ArrayBuffer>, calm = () => breath()): Promise<void> {
    // Decoded off the main thread: a picture of this size unpacked at first use is a dropped frame.
    const pictures = new ImageBitmapLoader().setOptions({
      premultiplyAlpha: 'none',
      colorSpaceConversion: 'none',
    });
    const [file, paint, height] = await Promise.all([
      download,
      again(() => pictures.loadAsync(this.phone ? skinSmallUrl : skinUrl)),
      again(() => pictures.loadAsync(this.phone ? highSmallUrl : highUrl)),
      MeshoptDecoder.ready,
    ]);
    const skin = new Texture(paint);
    const high = new Texture(height);
    skin.colorSpace = SRGBColorSpace;
    for (const t of [skin, high]) {
      t.flipY = false;
      t.generateMipmaps = true;
      t.minFilter = LinearMipmapLinearFilter;
      t.needsUpdate = true;
      t.anisotropy = this.phone ? 2 : 8;
    }
    this.skin.value = skin;
    this.high.value = high;
    const size = new Uint32Array(file, 0, 1)[0] ?? 0;
    const head = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, size))) as {
      range: number;
      parts: Part[];
    };
    const body = new Uint8Array(file, 4 + size);
    // One part a frame: unpacking all of it at once would be felt.
    for (const part of head.parts) {
      this.add(part, body, head.range);
      await breath();
      await calm();
    }
    // The model has no mortar behind the back wall: without it the joints open onto nothing.
    const bed = new PlaneGeometry(1.86, 1.9);
    bed.setAttribute('aTone', new BufferAttribute(new Float32Array(16).fill(0.8), 4));
    const mortar = new Mesh(bed, this.paint('mortar', 'in'));
    mortar.position.set(0, 0.8, -0.9285);
    mortar.receiveShadow = true;
    mortar.renderOrder = 3;
    this.scene.add(mortar);
    // The corner between the arch and the front was never filled.
    for (const x of [-0.95, 0.95]) {
      const lump = new BoxGeometry(0.2, 0.24, 0.03);
      lump.setAttribute('aTone', new BufferAttribute(new Float32Array(96).fill(0.7), 4));
      const m = new Mesh(lump, this.paint('mortar', 'face'));
      m.position.set(x, 1.285, 0.005);
      this.scene.add(m);
    }
    // The joint round the arch, over the ends of the cut bricks.
    const across = 0.6935;
    const collar = new RingGeometry(1.52, 1.541, 64, 1, Math.PI / 2 - across, across * 2);
    const n = collar.getAttribute('position').count;
    collar.setAttribute('aTone', new BufferAttribute(new Float32Array(n * 4).fill(0.86), 4));
    const joint = new Mesh(collar, this.paint('mortar', 'face'));
    joint.position.set(0, 0.1618, 0.1115);
    joint.receiveShadow = true;
    this.scene.add(joint);
    for (const side of [-1, 1]) {
      const bed = new PlaneGeometry(0.235, 0.012);
      bed.setAttribute('aTone', new BufferAttribute(new Float32Array(16).fill(0.86), 4));
      const m = new Mesh(bed, joint.material);
      m.position.set(side * 0.909, 1.243, 0.1115);
      m.rotation.z = side * 0.878;
      m.receiveShadow = true;
      this.scene.add(m);
    }
    // Mortar under the floor's edges: through the open joints one could see out of the kiln.
    for (const [w, h, d, x, y, z] of [
      [0.07, 0.06, 1.02, -0.868, -0.036, -0.46],
      [0.07, 0.06, 1.02, 0.868, -0.036, -0.46],
      [1.8, 0.01, 1.2, 0, -0.1, -0.4],
    ] as const) {
      const lump = new BoxGeometry(w, h, d);
      const n = lump.getAttribute('position').count;
      lump.setAttribute('aTone', new BufferAttribute(new Float32Array(n * 4).fill(0.7), 4));
      const m = new Mesh(lump, mortar.material);
      m.position.set(x, y, z);
      this.scene.add(m);
    }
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
    let pos = new Int16Array(part.vertices * 4);
    let nor = new Int8Array(part.vertices * 4);
    let tone = new Uint8Array(part.vertices * 4);
    const cone = part.material === 'cone';
    let faces = new Uint32Array(index.buffer);
    let skin = part.stride === 20 ? new Uint16Array(part.vertices * 2) : null;
    const word = new Uint16Array(raw.buffer);
    for (let i = 0; i < part.vertices; i++) {
      const b = i * part.stride;
      for (let k = 0; k < 3; k++) {
        pos[i * 4 + k] = short[b / 2 + k] ?? 0;
        nor[i * 4 + k] = small[b + 8 + k] ?? 0;
      }
      tone.set(raw.subarray(b + 12, b + 16), i * 4);
      if (skin) skin.set(word.subarray(b / 2 + 8, b / 2 + 10), i * 2);
    }
    if (part.name === 'face' && skin) {
      const more = infill({ position: pos, normal: nor, tone, skin, index: faces }, range);
      pos = more.position;
      nor = more.normal;
      tone = more.tone;
      skin = more.skin;
      faces = more.index;
    }
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(pos, 4, true));
    g.setAttribute('normal', new BufferAttribute(nor, 4, true));
    g.setAttribute('aTone', new BufferAttribute(tone, 4, true));
    if (skin) g.setAttribute('aSkin', new BufferAttribute(skin, 2, true));
    g.setIndex(new BufferAttribute(faces, 1));
    const bend: IUniform<number> = { value: 0 };
    const where =
      part.name.startsWith('door') || part.name === 'plug'
        ? 'door'
        : part.name === 'face'
          ? 'face'
          : 'in';
    const mesh = new Mesh(
      g,
      this.paint(part.material, where, cone ? bend : undefined, false, part.name),
    );
    mesh.scale.setScalar(range);
    mesh.castShadow = part.name !== 'mortar' && part.name !== 'walls' && part.name !== 'burners';
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.renderOrder = ORDER[part.name] ?? 0;
    if (where === 'door') {
      if (part.name === 'door') this.door.position.set(...part.at);
      else mesh.position.set(...part.at);
      // Nobody closes the spy hole while the cones are watched, so the plug is never in it.
      if (part.name === 'plug') return;
      if (part.name === 'door') this.masonry = new Masonry(g, range, part.at);
      if (part.name !== 'plug')
        mesh.customDepthMaterial = doorDepth(this.out, part.name === 'door_frame');
      this.door.add(mesh);
    } else {
      mesh.position.set(...part.at);
      this.scene.add(mesh);
      if (skin && (part.name === 'floor' || part.name === 'walls')) {
        const more = porch(
          part.name,
          { position: pos, normal: nor, tone, skin, index: faces },
          range,
        );
        const front = new Mesh(more, mesh.material);
        front.scale.setScalar(range);
        front.receiveShadow = true;
        front.renderOrder = mesh.renderOrder;
        this.porch.add(front);
      }
      if (part.material === 'prop') {
        // The prop that makes way for the lens is drawn a second time, as glass, so it can fade evenly.
        const veil = new Mesh(g, this.paint('prop', 'in', undefined, true));
        veil.scale.copy(mesh.scale);
        veil.position.copy(mesh.position);
        veil.frustumCulled = false;
        veil.receiveShadow = true;
        veil.renderOrder = 4;
        this.scene.add(veil);
      }
    }
    if (cone) {
      // Set a little askew, so that each one falls past its neighbour and not through it.
      mesh.rotation.y = -0.66;
      mesh.position.z -= 0.006;
      this.cones.push({ mesh, bend });
    }
  }

  private paint(
    name: string,
    where: 'in' | 'face' | 'door',
    bend?: IUniform<number>,
    veil = false,
    part = '',
  ): MeshStandardMaterial {
    const take = part === 'door';
    const bars = part === 'door_frame';
    const p = PAINT[name] ?? BRICK;
    const m = new MeshStandardMaterial({
      color: new Color(p.colour),
      roughness: p.rough,
      metalness: p.metal ?? 0,
      transparent: veil,
    });
    const tile = name === 'tile';
    const prop = name === 'prop';
    const brick = name === 'brick';
    const shelf = name === 'shelf';
    m.customProgramCacheKey = () =>
      `kiln-${where}-${bend ? 'bend' : tile || prop || brick || shelf || name === 'mortar' ? name : 'still'}${veil ? '-veil' : ''}${take || bars ? `-${part}` : ''}`;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, {
        uHeat: this.heat,
        uTime: this.time,
        uOffset: { value: p.offset },
        uBend: bend ?? { value: 0 },
        uNumber: { value: Number(part.slice(5)) || 0 },
        uProp: this.prop,
        uShut: this.shut,
        uOut: this.out,
        uBurn: this.burn,
        uLit: this.lit,
        uGas: this.gas,
        ...noise,
        uSkinMap: this.skin,
        uHighMap: this.high,
      });
      sh.vertexShader = sh.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${tile ? '' : 'attribute vec4 aTone;'} varying vec4 vTone; varying vec3 vW, vL, vN; ${brick ? 'attribute vec2 aSkin; varying vec2 vSkin;' : ''} ${bend ? `varying vec4 vC; uniform float uBend;\n${CONE}` : ''}${take ? TAKE : bars ? BARS : ''}`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `#include <beginnormal_vertex>\nvTone = ${tile ? 'vec4(.9, .9, .9, 1.)' : 'aTone * vec4(1.1, 1.1, 1.1, 1.)'};${bend ? 'vC = vec4(position * 2400., normal.x); vec3 coneN = objectNormal, coneP = position; leanOver(coneP, coneN); objectNormal = coneN;' : ''}${take ? 'vec3 brickP = position, brickN = objectNormal; take(brickP, brickN); objectNormal = brickN;' : ''}`,
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>\n${bend ? 'transformed = coneP;' : take ? 'transformed = brickP;' : bars ? 'draw_(transformed);' : ''}
          vec4 own = vec4(transformed, 1.);
          #ifdef USE_INSTANCING
          own = instanceMatrix * own;
          #endif
          vN = objectNormal; vL = ${take ? 'position' : 'own.xyz'} * ${tile ? '1.' : '2.4'}; vW = (modelMatrix * own).xyz; ${brick ? 'vSkin = aSkin;' : ''}`,
        );
      sh.fragmentShader = sh.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec4 vTone; varying vec3 vW, vL, vN; uniform float uHeat, uTime, uOffset, uProp, uShut, uLit;\n${NOISE}\n${HEAT}\n${BURNERS}\n${FIRE}${brick ? SKIN : ''}${bend ? `varying vec4 vC; uniform float uNumber;\n${STAMP}` : ''}`,
        )
        .replace(
          '#include <color_fragment>',
          /* glsl */ `#include <color_fragment>
          ${prop ? (veil ? 'if (abs(vW.x) >= .06 || vW.z <= -.3 || uProp < .002 || uProp > .998) discard; diffuseColor.a = 1. - uProp;' : 'if (abs(vW.x) < .06 && vW.z > -.3 && uProp >= .002) discard;') : ''}
          float sand, wet_ = 0., deep_ = 0.; vec3 bulge_ = vec3(0.);
          ${
            brick
              ? /* glsl */ `
          vec3 baked = texture2D(uSkinMap, vSkin).rgb; deep_ = 1. - texture2D(uHighMap, vSkin).r;
          sand = clamp(.5 + (dot(baked, vec3(.3, .55, .15)) - .33) * 1.6, 0., 1.);
          vec3 who = floor(vTone.rgb * 255. + .5); float id = fract(dot(who, vec3(.1370, .2713, .4191))), id2 = fract(id * 7.13);
          diffuseColor.rgb = baked;
          if (uLit > .5) {
          /* no two bricks came out of their own firing alike: buff, straw, a few toasted, a few grey */
          vec3 tint = mix(vec3(.80, .78, .75), vec3(1.12, 1.08, 1.02), id); tint = mix(tint, vec3(1.02, .76, .54), step(.80, id2)); tint = mix(tint, vec3(.70, .71, .72), step(id2, .10));
          diffuseColor.rgb = baked * tint * (.55 + .45 * vTone.rgb);
          ${
            where === 'door'
              ? 'float reek = smoothstep(.5, .8, fbm(vL * vec3(5., 3., 5.) + 2.)) * .35; diffuseColor.rgb *= 1. - reek * vec3(.8, .9, 1.); }'
              : `
          /* the burners have licked the walls for years: soot in tongues above the ports, brown flash higher up */
          if (abs(vW.x) > .5 && vW.y < 1.5 && vW.z < .0) {
          float near_ = min(abs(vW.z + .22), abs(vW.z + .70)), up_ = max(vW.y, 0.);
          float tongue_ = exp(-pow(near_ / (.055 + .13 * up_), 2.)) * smoothstep(1.05, .0, up_ + (fbm(vec3(vW.z * 7., up_ * 3., 1.)) - .5) * .7) * smoothstep(.50, .74, abs(vW.x)) * step(vW.z, .0);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.20, .175, .16), tongue_ * (.70 + .3 * fbm(vL * 30.)));
          }
          float flash_ = smoothstep(.42, .72, fbm(vW * vec3(2.6, 2., 2.6) + 5.)) * step(vW.z, .0); diffuseColor.rgb *= mix(vec3(1.), vec3(.86, .68, .52), flash_ * .8);
          }`
          }`
              : /* glsl */ `
          sand = fbm(vL * 190.);
          ${bend ? 'deep_ = stamped(vC, uNumber); diffuseColor.rgb *= 1. - .55 * deep_; deep_ *= 1.5;' : ''}
          if (uLit > .5) {
          float stain = fbm(vL * 7.);
          diffuseColor.rgb *= vTone.rgb * (.80 + .34 * sand) * mix(vec3(1.04, 1., .95), vec3(.82, .80, .80), smoothstep(.35, .85, stain));
          diffuseColor.rgb *= 1. - .24 * smoothstep(.74, .92, vnoise(vL * 560.));
          }`
          }
          ${
            shelf
              ? /* glsl */ `
          /* a black carbide slab under white kaolin wash: brushed on, thick in places, flaked off where shelves were stacked */
          if (uLit > .5) {
          vec3 core = vec3(.165, .145, .125) * (.7 + .6 * sand); float top_ = smoothstep(.5, .8, vN.y);
          float brushed = fbm(vec3(vL.x * 5. + vL.z * 1.4, vL.z * 34., 2.)), lump = fbm(vL * 26. + 3.), fine_ = vnoise(vL * 330.);
          float lost = smoothstep(.70, .76, lump * .8 + fine_ * .12 + .10 * vnoise(vL * 95.)) * .9;
          /* down the edge the wash ran in short tongues and stopped */
          float along_ = abs(vN.x) > abs(vN.z) ? vL.z : vL.x, run_ = fbm(vec3(along_ * 8., 1., 5.)) * .55 + pow(vnoise(vec3(along_ * 46., 2., 5.)), 3.) * .75 + vnoise(vec3(along_ * 190., 3., 5.)) * .07;
          float below = .2 - fract((vW.y - .13) / .4 + .5) * .4; /* how far under the top of its shelf */
          float side_ = smoothstep(.0022, -.0012, below - .006 - .013 * run_ - .002 * fine_) * (.86 + .14 * brushed);
          float wash = mix(side_, (.90 + .10 * smoothstep(.2, .6, brushed)) * (1. - lost), top_);
          vec3 lime = diffuseColor.rgb * (.90 + .16 * brushed) * (.95 + .10 * lump);
          /* rings where somebody else's pots stood and flashed the wash, one firing over another */
          vec2 rc = floor(vL.xz * 2.9), rf = fract(vL.xz * 2.9) - .5; float rr = h31(vec3(rc, 2.)); vec2 rp = rf - (vec2(h31(vec3(rc, 3.)), h31(vec3(rc, 5.))) - .5) * .5;
          float ring_ = exp(-pow((length(rp) - .17 - .11 * rr) / .016, 2.)) * step(.35, rr) * (.4 + .6 * vnoise(vec3(vL.xz * 31., 4.))) * top_;
          lime *= mix(vec3(1.), vec3(.74, .56, .42), ring_ * .75);
          diffuseColor.rgb = mix(core, lime, wash);
          /* where glaze ran off a pot: a glassy button nobody has ground away yet, in a toasted halo */
          vec2 dc = floor(vL.xz * 5.), df = fract(vL.xz * 5.) - .5; float dr = h31(vec3(dc, 4.)); vec2 dp = df - (vec2(h31(vec3(dc, 6.)), h31(vec3(dc, 8.))) - .5) * .6;
          float big = .030 + .10 * (dr - .72), far_ = length(dp) * (1. + .13 * sin(atan(dp.y, dp.x) * 3. + dr * 20.)) / big, has = step(.72, dr) * top_;
          diffuseColor.rgb *= 1. - has * smoothstep(2.4, .9, far_) * vec3(.10, .24, .34);
          float drop_ = has * (1. - smoothstep(.92, 1.04, far_));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.075, .125, .085), vec3(.050, .020, .012), step(.86, dr)) * (1.3 - .5 * far_), drop_); wet_ = drop_;
          bulge_ = vec3(dp.x, 0., dp.y) / big * drop_ * far_ * .9;
          }`
              : prop
                ? /* glsl */ `
          /* extruded cordierite: faint draw lines, wash wiped off dirty fingers near the ends, flame-side toasting */
          if (uLit > .5) {
          float end_ = abs(fract((vW.y - .13) / .4) - .5) * 2., draw_ = vnoise(vec3(vL.x * 260., vL.y * 3., vL.z * 260.));
          diffuseColor.rgb *= .93 + .14 * draw_;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.70, .67, .61) * (.85 + .25 * sand), smoothstep(.84, .97, end_ + (fbm(vL * vec3(30., 12., 30.)) - .5) * .34) * .8);
          diffuseColor.rgb *= mix(vec3(1.), vec3(.86, .66, .48), smoothstep(.42, .70, fbm(vec3(vL.x * 4., vL.y * 2.2, vL.z * 4.) + 9.)) * .7);
          float speck = smoothstep(.70, .76, vnoise(vL * 170.) * .5 + vnoise(vL.zxy * 390.) * .5); diffuseColor.rgb *= 1. - speck * vec3(.15, .22, .27);
          }`
                : ''
          }`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = mix(roughness, .08, wet_);',
        )
        .replace(
          '#include <normal_fragment_maps>',
          brick
            ? 'normal = carved(normal);'
            : /* glsl */ `if (uLit > .5) { vec3 q = vL * 210.; float e = .35; vec3 gr = vec3(vnoise(q + vec3(e,0.,0.)) - vnoise(q - vec3(e,0.,0.)), vnoise(q + vec3(0.,e,0.)) - vnoise(q - vec3(0.,e,0.)), vnoise(q + vec3(0.,0.,e)) - vnoise(q - vec3(0.,0.,e)));
          normal = normalize(normal - (viewMatrix * vec4(gr * (1. - wet_) * ${prop ? '.09' : '.17'} - bulge_, 0.)).xyz);
           }`,
        )
        .replace(
          '#include <aomap_fragment>',
          /* glsl */ `{ float ao = mix(vTone.a, 1., .06); float deep = ${where === 'in' ? 'smoothstep(.05, -.85, vW.z)' : '0.'};
          reflectedLight.indirectDiffuse *= mix(.30, 1., ao) * mix(1., .72, deep) * (1. - uShut * ${where === 'in' ? '1.' : '0.'}); reflectedLight.indirectSpecular *= ao * mix(1., .4, deep) * .5 * (1. - uShut * ${where === 'in' ? '1.' : '0.'});
          reflectedLight.directDiffuse *= mix(.55, 1., ao);
          reflectedLight.directDiffuse += diffuseColor.rgb * burners(vW, inverseTransformDirection(normal, viewMatrix)) * .062 * mix(.35, 1., ao)${where === 'in' ? '' : ' * .5'}; }`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `{
          if (uHeat > 300.) {
          float inside = ${where === 'in' ? 'smoothstep(.10, -.14, vW.z)' : where === 'face' ? 'smoothstep(.09, .0, vW.z) * .72' : 'smoothstep(.035, -.058, vL.z)'};
          float side = smoothstep(.42, .80, abs(vW.x));
          float lick = fbm(vec3(vW.x * 3., vW.y * 4.2 - uTime * 2.6, vW.z * 5. + uTime * .3));
          float flame = side * smoothstep(1.5, .0, vW.y) + smoothstep(1.02, 1.42, vW.y) * .8;
          float wide = mix(1., 1.55, smoothstep(950., 1285., uHeat)); /* the lens stops down, so small differences show */
          float t = 20. + (uHeat - 20.) * mix(.24, 1., inside);
          /* the arrises of the brick: what looks up at the fire is a little hotter than what looks down */
          /* no two joints were laid with the same trowel: some are open and burn, some are shut and only show */
          float gap_ = uHeat > 640. ? vnoise(vW * vec3(9., 12., 9.) + 3.) : .5; gap_ = smoothstep(.22, .80, gap_);
          float relief_ = ${brick ? '(inverseTransformDirection(normal, viewMatrix).y - normalize(vN).y) * 110.' : '0.'};
          t += step(300., uHeat) * inside * (uOffset * wide - inverseTransformDirection(normal, viewMatrix).z * (uOffset < -90. ? 110. : 34.) * wide + relief_ + (1. - vTone.a) * 62. + deep_ * ${brick ? '(20. + 150. * gap_)' : '90.'} + (vTone.g - .9) * 230. + flame * (lick - .30) * 150. + (sand - .5) * ${brick ? '84.' : shelf ? '78.' : '40.'} - (1. - side) * 26. - ${brick ? '150.' : '46.'} * smoothstep(560., 800., uHeat) - ${brick ? '120.' : '70.'} * smoothstep(960., 1230., uHeat)${name === 'mortar' ? ' - 210. * (1. - gap_)' : ''});
          totalEmissiveRadiance += (heat(t) * (.80 + .30 * (1. - vTone.a)) * ${brick ? 'mix(1., .74 - .22 * smoothstep(.35, 1.35, vW.y), smoothstep(760., 1180., uHeat))' : name === 'mortar' ? '(.30 + .62 * gap_)' : 'mix(1., .84, smoothstep(900., 1200., uHeat))'} + FLAME * fire(vW, inverseTransformDirection(normal, viewMatrix)) * ${brick ? '.10' : '.20'} * (.55 + .9 * sand) * vTone.a) * smoothstep(.0, .25, inside + .02);
          }
          ${where === 'door' ? 'if (uShut > .001) { vec2 q = (vL.xy - vec2(.887, .989)) * vec2(.8, 1.); totalEmissiveRadiance += diffuseColor.rgb * heat(uHeat + 120.) * uShut * (.75 * exp(-length(q) / .040) + .16 * exp(-length(q) / .15)); }' : ''}
          }`,
        );
    };
    return m;
  }

  /** Thirty-one other people's pots, drawn in eight batches. */
  seat(f: Firing, mine: number): void {
    if (this.guests.length === 0) {
      const g = latheGeometry(this.phone ? 40 : 64, this.phone ? 4 : 3);
      const shared = {
        ...ceramicUniforms(makePath()),
        uFloor: { value: this.floor },
        uLit: this.others,
        uBurn: this.burn,
      };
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
        mesh.renderOrder = -3;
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
        // Nothing stands right behind the visitor's piece: its outline has to be its own.
        if (id === mine + 7 && isBack(id)) at.x += columnOf(id) > 2 ? -0.076 : 0.076;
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

  /**
   * Steps aside whatever stands between the lens and a piece on the back row. The middle prop goes for
   * the place behind it, and with `prop` for the two beside that as well.
   */
  clear(mine: number, amount: number, prop: 0 | 1): void {
    this.nearProp = Math.abs(columnOf(mine) - 3) < 1 + prop ? amount * 1.01 : 0;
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

  update(o: {
    heat: number;
    day: number;
    /** 1 when the daylight is the first of the morning. */
    dawn: number;
    /** What the other pieces get of it, 0.51…1: the first sun through the wall is for the visitor's. */
    shade: number;
    /** Share of the door that has been taken down, 0…1. Beyond 1 it is not there at all. */
    out: number;
    /** 1 while the lens is at the door: the prop in front of it is not drawn. */
    plug: number;
    burn: number;
    fired: number;
    /** 1 while the glaze on everything is still dust. */
    raw: number;
    /** 1 while the gas burns. */
    gas: number;
    time: number;
  }): void {
    this.heat.value = o.heat;
    this.time.value = o.time;
    this.gas.value = o.gas;
    this.fire.value = o.gas * Math.min(1, Math.max(0, (o.heat - 640) / 260));
    breathe(this.burn.value, o.burn, o.time);
    this.lit.value = o.day > 0.001 || o.burn > 0.001 ? 1 : 0;
    this.others.value = this.lit.value * o.shade;
    this.sun.intensity = 3.4 * o.day;
    // Morning comes in low and yellow, and turns to plain day while the wall comes down.
    this.sun.color.setRGB(lerp(0.9, 1, o.dawn), lerp(0.93, 0.62, o.dawn), lerp(1, 0.32, o.dawn));
    this.scene.environmentIntensity = 1.05 * o.day;
    this.door.visible = o.out < 1;
    this.out.value = o.out;
    const gap = Math.min(1, Math.max(0, (o.out - 0.08) / 0.5));
    this.shut.value = 1 - gap * gap * (3 - 2 * gap);
    this.prop.value = o.plug > 0.5 ? 1.01 : this.nearProp;
    for (const g of this.guests) g.material.envMapIntensity = this.indoors;
    this.floor.setScalar(0.24 * this.indoors);
    const u = this.guests[0]?.u;
    if (u) {
      u.uHeat.value = o.heat;
      u.uFired.value = o.fired;
      u.uGlazed.value = 1;
      u.uRaw.value = o.raw;
      u.uGas.value = o.gas;
      // Dried on the rack for a week, and bone dry by the time the kettle would boil.
      u.uWet.value = 0.12 * Math.min(1, Math.max(0, (120 - o.heat) / 60));
    }
    // Cone 9 goes down at 1260, 10 at 1285, 11 has only begun to lean when the burners are shut.
    const fall = (a: number, b: number) => {
      const t = Math.min(1, Math.max(0, (this.peak(o.heat) - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const bends = [fall(1222, 1262), fall(1256, 1306), fall(1280, 1325)];
    this.cones.forEach((c, i) => (c.bend.value = bends[i] ?? 0));
  }

  /** The two pictures of the brick, to be handed to the graphics chip one at a time. */
  get pictures(): (Texture | null)[] {
    return [this.skin.value, this.high.value];
  }

  /** Plans the taking down for the piece that has to be seen first. */
  notch(place: number): void {
    if (!this.masonry || place === this.notched) return;
    this.notched = place;
    const spot = placeAt(place);
    // Where the piece stands on the back wall, seen by a lens that is always a little to one side.
    const line = spot.x + Math.sign(spot.x || -1) * 0.12 * (spot.z + 0.85);
    this.aside.value.set(besides(line), line);
    this.masonry.notch(spot.x, spot.y);
  }
  /** How many bricks have been touched so far: each one can be heard. */
  get taken(): number {
    const turns = this.masonry?.turns ?? [];
    let n = 0;
    while (n < turns.length && (turns[n] ?? 1) < this.out.value) n++;
    return n;
  }

  /** What casts shadows here and can move: the pieces that step aside, the bricks that come out. */
  get state(): number {
    return this.hidden * 1000 + Math.round(this.prop.value * 400);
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
