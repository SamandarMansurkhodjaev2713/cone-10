import {
  Color,
  HalfFloatType,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  NoToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PlaneGeometry,
  type PerspectiveCamera,
  Scene,
  ShaderChunk,
  ShaderMaterial,
  Vector2,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import { breath } from './breath';
import { NOISE, noise } from './glsl';

/**
 * One point with an impossible number in it spreads through the small copies of the picture and comes
 * back as a black block. No surface is allowed to write one. Bits are compared, because a compiler
 * may assume that such numbers never happen and throw `isnan` away.
 */
ShaderChunk.opaque_fragment += /* glsl */ `
gl_FragColor.rgb = mix(min(gl_FragColor.rgb, vec3(2e4)), vec3(0.), equal(floatBitsToUint(gl_FragColor.rgb) & uvec3(0x7f800000u), uvec3(0x7f800000u)));
`;

export interface View {
  scene: Scene;
  camera: PerspectiveCamera;
  /** Colour behind everything, sRGB, exactly as the page paints it. */
  back: Color;
  /** Shimmer of the air in front of the lens, 0…1 */
  shimmer: number;
  glow: number;
  exposure: number;
  /** Steam in the front between two scenes, 0…1. Taken from the scene that comes second. */
  steam: number;
  /** Something that casts a shadow has moved since the last frame. */
  shadows: boolean;
  /** Sets the scene up, when two views share one. */
  pose: (() => void) | null;
}

/**
 * One renderer, one target for the scene on screen, a second one only while hot air changes scenes.
 * Tone mapping, haze and grain happen in a single last pass.
 */
export class Stage {
  readonly renderer: WebGLRenderer;
  private a: WebGLRenderTarget;
  private b: WebGLRenderTarget | null = null;
  private readonly quad: Mesh<PlaneGeometry, ShaderMaterial>;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly scene = new Scene();
  private size = new Vector2(1, 1);
  private scale = 1;
  private css: [number, number] = [1, 1];

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly phone: boolean,
  ) {
    this.renderer = new WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    // Asking the driver what it thinks of a program waits until it has an answer.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.setClearColor(0x000000, 0);
    this.a = this.target(phone ? 2 : 4, true);
    const material = new ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...noise,
        tA: { value: this.a.texture },
        tB: { value: null },
        uMix: { value: 0 },
        uTime: { value: 0 },
        uAspect: { value: 1 },
        uBackA: { value: new Color() },
        uBackB: { value: new Color() },
        uShimmer: { value: new Vector2() },
        uGlow: { value: new Vector2() },
        uExposure: { value: new Vector2(1, 1) },
        uPart: { value: new Vector2(1, 1) },
        uSteam: { value: 0 },
      },
      vertexShader:
        'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */ `
      varying vec2 vUv; uniform sampler2D tA, tB; uniform float uMix, uTime, uAspect, uSteam; uniform vec3 uBackA, uBackB; uniform vec2 uShimmer, uGlow, uExposure, uPart;
      ${NOISE}
      vec3 film(vec3 x){ /* Hill curve fitted to a print film; keeps orange orange until it is really hot */
        x = mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777) * x;
        x = (x * (x + .0245786) - .000090537) / (x * (.983729 * x + .4329510) + .238081);
        return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602) * x, 0., 1.);
      }
      vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, 0.), vec3(1. / 2.4)) - .055, step(.0031308, c)); }
      vec3 look(sampler2D t, vec2 uv, vec3 back, float glow, float ex){
        vec2 s = uv * uPart; vec4 c = texture2D(t, s);
        if (glow > .001) {
          /* everything in a kiln shines alike, so the eye leans on edges: so does the lens */
          vec3 d = (c.rgb - textureLod(t, s, 1.3).rgb) * .75 + (c.rgb - textureLod(t, s, 3.).rgb) * .30;
          c.rgb += clamp(d, -.34 * c.rgb, .34 * c.rgb) * min(1., glow * 1.8);
          vec3 g = textureLod(t, s + vec2(.004, .006), 4.).rgb * .30 + textureLod(t, s - vec2(.008, .004), 5.).rgb * .36 + textureLod(t, s + vec2(-.01, .012), 6.).rgb * .34;
          c.rgb = mix(c.rgb, g, .16 * glow) + g * .05 * glow;
        }
        vec2 q = uv - vec2(.36, .72); float fall = dot(q, q * vec2(1., .8));
        vec3 wall = back * (1.035 - fall * .16);
        return srgb(film(c.rgb / max(c.a, .004) * ex)) * c.a + wall * (1. - c.a);
      }
      vec2 air(vec2 uv, float scale, float speed){
        vec2 p = vec2(uv.x * uAspect, uv.y) * scale;
        float a = fbm(vec3(p.x, p.y * .55 - uTime * speed, uTime * .11)), b = fbm(vec3(p.x + 31.7, p.y * .55 - uTime * speed * 1.13, 4. + uTime * .13));
        return vec2(a, b) * 2. - 1.;
      }
      /* Heat haze. Hot air climbs in thin sheets, each a little lighter than the next, and light is bent
         along the slope between them: the edges stay sharp, they only sway. Returns bend and slope. */
      float sheet(vec2 p, float w){
        float a = abs(vnoise(vec3(p.x * 9.5 + w * 2.6, p.y * 2.7 - uTime * 2.3, uTime * .40)) * 2. - 1.);
        float b = abs(vnoise(vec3(p.x * 21. - w * 3.1, p.y * 6.1 - uTime * 4.1, uTime * .55 + 7.)) * 2. - 1.);
        return (1. - a) * (1. - a) * .72 + (1. - b) * (1. - b) * .28;
      }
      vec2 haze(vec2 uv){
        vec2 p = vec2(uv.x * uAspect, uv.y);
        float w = vnoise(vec3(p.x * 2.6, p.y * 1.5 - uTime * .7, uTime * .21));
        float o = sheet(p, w), e = .012;
        return vec2(sheet(p + vec2(e, 0.), w) - o, sheet(p + vec2(0., e), w) - o) * smoothstep(.22, .62, w);
      }
      void main(){
        vec2 uv = vUv; float m = uMix;
        float sh = mix(uShimmer.x, uShimmer.y, step(.5, m));
        vec2 d = vec2(0.);
        float gleam = 0.;
        if (sh > .001) { vec2 h = haze(uv) * sh * (.5 + .5 * uv.y); d = h * vec2(-.0165 / uAspect, -.0165); gleam = h.x * .09; }
        vec3 c;
        if (m > .0005 && m < .9995) {
          /* a front of hot air climbs the frame; above it the old scene, below it the next one */
          vec2 w = air(uv, 3.2, .9), w2 = air(uv + 5.3, 8.5, 1.9);
          float line = m * 1.9 - .45 + w.x * .20 + w2.x * .06;
          float t = smoothstep(-.17, .17, line - uv.y);
          float boil = exp(-pow((line - uv.y) / .26, 2.)) * smoothstep(0., .12, m) * smoothstep(1., .88, m);
          vec2 k = (w * vec2(.022, .038) + w2 * vec2(.008, .014)) * boil + d;
          vec3 A = vec3(0.), B = vec3(0.);
          float grain = h31(vec3(gl_FragCoord.xy, 7.));
          for (int i = 0; i < 6; i++) { float f = .55 + .18 * (float(i) + grain); vec2 u = clamp(uv + k * f, .002, .998);
            if (t < .999) A += look(tA, u, uBackA, uGlow.x, uExposure.x); if (t > .001) B += look(tB, u, uBackB, uGlow.y, uExposure.y); }
          c = mix(A, B, t) / 6.;
          /* the last water leaves as steam: thick where the front stands, in rags above it */
          if (uSteam > .001) {
            float rag = fbm(vec3(uv.x * uAspect * 3.4 + w.x * .5, uv.y * 2.1 - uTime * .42 - m * 1.3, uTime * .10));
            float far = line - uv.y, veil = exp(-pow(far / .30, 2.)) * smoothstep(.0, .22, m) * smoothstep(1., .72, m);
            c = mix(c, vec3(.925, .945, .915) - .10 * rag, clamp(veil * (.28 + 1.15 * smoothstep(.30, .66, rag)), 0., .97) * uSteam);
          }
        } else c = m < .5 ? look(tA, clamp(uv + d, .001, .999), uBackA, uGlow.x, uExposure.x) : look(tB, clamp(uv + d, .001, .999), uBackB, uGlow.y, uExposure.y);
        c *= 1. + gleam;
        c += (h31(vec3(gl_FragCoord.xy, fract(uTime) * 91.)) - .5) * .014;
        gl_FragColor = vec4(c, 1.);
      }`,
    });
    this.quad = new Mesh(new PlaneGeometry(2, 2), material);
    this.quad.frustumCulled = false;
    this.scene.add(this.quad);
  }

  private target(samples: number, mips: boolean): WebGLRenderTarget {
    return new WebGLRenderTarget(this.size?.x || 4, this.size?.y || 4, {
      type: HalfFloatType,
      samples,
      generateMipmaps: mips,
      minFilter: mips ? LinearMipmapLinearFilter : LinearFilter,
      magFilter: LinearFilter,
    });
  }

  /**
   * Share of the target that is drawn into, 0.4…1. Nothing is allocated when it changes, so the
   * frame clock may move it without a hitch.
   */
  quality = 1;

  /** The pixel budget keeps memory flat on big screens. */
  resize(width: number, height: number): void {
    const budget = this.phone ? 1.15e6 : 2.8e6;
    const dpr = Math.min(devicePixelRatio || 1, this.phone ? 2 : 1.75);
    this.scale = Math.min(dpr, Math.sqrt(budget / (width * height)));
    this.css = [width, height];
    this.size.set(Math.round(width * this.scale), Math.round(height * this.scale));
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.size.x, this.size.y, false);
    this.a.setSize(this.size.x, this.size.y);
    this.b?.setSize(this.size.x, this.size.y);
    const aspect = this.quad.material.uniforms['uAspect'];
    if (aspect) aspect.value = width / height;
  }

  /** How many times the pixel budget covers the target, 1 and more. */
  get slack(): number {
    return Math.max(1, (this.phone ? 1.15e6 : 2.8e6) / (this.size.x * this.size.y));
  }

  get aspect(): number {
    return this.css[0] / this.css[1];
  }

  /** What the last frame showed, kept while hot air carries the page somewhere far. */
  private readonly kept = { back: new Color(), glow: 0, exposure: 1, shimmer: 0, where: 'a' };
  /** Keeps the picture as it is now; the next frames are drawn under it with `leap`. */
  freeze(): void {
    this.b ??= this.target(0, true);
    const u = this.quad.material.uniforms;
    // Of two scenes in the air the nearer one is kept.
    const late = (u['uMix']?.value as number) >= 0.5;
    const k = this.kept;
    k.where = late ? 'b' : 'a';
    k.back.copy(u[late ? 'uBackB' : 'uBackA']?.value as Color);
    const side = late ? 'y' : 'x';
    k.glow = (u['uGlow']?.value as Vector2)[side];
    k.exposure = (u['uExposure']?.value as Vector2)[side];
    k.shimmer = (u['uShimmer']?.value as Vector2)[side];
  }

  private paint(v: View, target: WebGLRenderTarget, w: number, h: number): void {
    v.pose?.();
    target.viewport.set(0, 0, w, h);
    this.renderer.setRenderTarget(target);
    this.renderer.clear();
    this.renderer.shadowMap.needsUpdate = v.shadows;
    this.renderer.render(v.scene, v.camera);
  }

  /** `leap` is how far the front has climbed over the frozen picture, 0 when there is none. */
  render(from: View, to: View | null, mix: number, time: number, leap = 0): void {
    const u = this.quad.material.uniforms;
    const set = (k: string, v: unknown) => {
      const slot = u[k];
      if (slot) slot.value = v;
    };
    const pair = (k: string, x: number, y: number) => (u[k]?.value as Vector2).set(x, y);
    // Quality is an area; the sides shrink by its root.
    const side = Math.sqrt(this.quality);
    const w = Math.round(this.size.x * side);
    const h = Math.round(this.size.y * side);
    pair('uPart', w / this.size.x, h / this.size.y);
    set('uTime', time % 600);
    if (leap > 0) {
      const k = this.kept;
      const old = k.where === 'a' ? this.a : (this.b ?? this.a);
      const live = k.where === 'a' ? (this.b ?? this.a) : this.a;
      const v = to && mix >= 0.5 ? to : from;
      this.paint(v, live, w, h);
      set('tA', old.texture);
      set('tB', live.texture);
      set('uMix', leap);
      set('uSteam', 0);
      set('uBackA', k.back);
      set('uBackB', v.back);
      pair('uShimmer', k.shimmer, v.shimmer);
      pair('uGlow', k.glow, v.glow);
      pair('uExposure', k.exposure, v.exposure);
    } else {
      const both = to !== null && mix > 0.0005 && mix < 0.9995;
      const first = to !== null && mix >= 0.9995 ? to : from;
      this.paint(first, this.a, w, h);
      if (both && to) {
        this.b ??= this.target(0, true);
        this.paint(to, this.b, w, h);
      }
      const second = both && to ? to : first;
      set('tA', this.a.texture);
      set('tB', this.b?.texture ?? null);
      set('uMix', both ? mix : 0);
      set('uSteam', second.steam);
      set('uBackA', first.back);
      set('uBackB', second.back);
      pair('uShimmer', first.shimmer, second.shimmer);
      pair('uGlow', first.glow, second.glow);
      pair('uExposure', first.exposure, second.exposure);
    }
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.flat);
  }

  /**
   * Compiles off the clock. The target has to be the real one while asking: programs differ by
   * output colour space, and a set compiled for the screen would all be built again on first use.
   */
  compile(v: View): Promise<unknown> {
    this.renderer.setRenderTarget(this.a);
    const done = this.renderer.compileAsync(v.scene, v.camera);
    this.renderer.setRenderTarget(null);
    return done;
  }

  /** The last program of all, the one that lays the picture on the screen. */
  compileLens(): Promise<unknown> {
    this.renderer.setRenderTarget(null);
    return this.renderer.compileAsync(this.scene, this.flat);
  }

  /** The same, one object a frame: writing out twenty programs at once stops the wheel. */
  async compileGently(v: View): Promise<void> {
    for (const child of [...v.scene.children]) {
      if ('isLight' in child) continue;
      this.renderer.setRenderTarget(this.a);
      this.renderer.compile(child, v.camera, v.scene);
      this.renderer.setRenderTarget(null);
      await breath();
    }
    await this.compile(v);
  }

  /** The second scene's target is made before anyone scrolls: made on demand it would cost a frame. */
  prepare(): void {
    this.b ??= this.target(0, true);
    this.renderer.setRenderTarget(this.b);
    this.renderer.clear();
    this.renderer.setRenderTarget(null);
  }

  rehearse(v: View): void {
    this.renderer.shadowMap.needsUpdate = true;
    const t = new WebGLRenderTarget(16, 16, { type: HalfFloatType, samples: this.a.samples });
    this.renderer.setRenderTarget(t);
    this.renderer.render(v.scene, v.camera);
    this.renderer.setRenderTarget(null);
    t.dispose();
  }

  dispose(): void {
    this.a.dispose();
    this.b?.dispose();
    this.quad.geometry.dispose();
    this.quad.material.dispose();
    this.renderer.dispose();
  }
}
