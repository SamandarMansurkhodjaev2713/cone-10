import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  LinearMipmapLinearFilter,
  Mesh,
  type PerspectiveCamera,
  ShaderMaterial,
  Vector3,
} from 'three';

const SIGNS = '0123456789°';
const EM = 200;
const MAX = 5;

/** The temperature, set in the headline face and stood in the kiln behind the pot. */
export class Digits {
  readonly mesh: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly cells: { x: number; w: number }[] = [];
  private readonly width: number;
  private text = '';
  /** Width of the current number in units of its height. */
  span = 1;

  constructor(font: string) {
    const canvas = document.createElement('canvas');
    const g = canvas.getContext('2d');
    let x = 0;
    if (g) {
      g.font = `900 ${EM}px ${font}`;
      for (const s of SIGNS) {
        const w = Math.ceil(g.measureText(s).width);
        this.cells.push({ x: x + 6, w });
        x += w + 12;
      }
    }
    this.width = Math.max(4, x);
    canvas.width = this.width;
    canvas.height = EM;
    if (g) {
      g.font = `900 ${EM}px ${font}`;
      g.fillStyle = '#fff';
      g.textBaseline = 'alphabetic';
      SIGNS.split('').forEach((s, i) => g.fillText(s, this.cells[i]?.x ?? 0, EM * 0.8));
    }
    const map = new CanvasTexture(canvas);
    map.minFilter = LinearMipmapLinearFilter;
    map.anisotropy = 4;
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(MAX * 12), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(MAX * 8), 2));
    geometry.setIndex(
      [...Array(MAX).keys()].flatMap((i) => [0, 2, 1, 1, 2, 3].map((k) => k + i * 4)),
    );
    this.mesh = new Mesh(
      geometry,
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { tMap: { value: map }, uColour: { value: new Color() }, uShow: { value: 0 } },
        vertexShader:
          'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader:
          'varying vec2 vUv; uniform sampler2D tMap; uniform vec3 uColour; uniform float uShow; void main(){ gl_FragColor = vec4(uColour, texture2D(tMap, vUv).a * uShow); }',
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  write(text: string): void {
    if (text === this.text) return;
    this.text = text;
    const pos = this.mesh.geometry.getAttribute('position') as BufferAttribute;
    const uv = this.mesh.geometry.getAttribute('uv') as BufferAttribute;
    const cells = [...text].map((s) => this.cells[SIGNS.indexOf(s)] ?? { x: 0, w: 0 });
    const total = cells.reduce((a, c) => a + c.w * 0.965, 0) / EM;
    let x = -total / 2;
    for (let i = 0; i < MAX; i++) {
      const c = cells[i] ?? { x: 0, w: 0 };
      const w = c.w / EM;
      [0, 1, 2, 3].forEach((k) => {
        const right = k > 1 ? 1 : 0;
        const up = k % 2;
        pos.setXYZ(i * 4 + k, x + w * right, up, 0);
        uv.setXY(i * 4 + k, (c.x + c.w * right) / this.width, up);
      });
      x += w * 0.965;
    }
    this.span = total;
    pos.needsUpdate = uv.needsUpdate = true;
  }

  /** Stands the number across the view at `depth`, `height` metres tall, its foot on `y`. */
  place(camera: PerspectiveCamera, at: Vector3, height: number, colour: Color, show: number): void {
    this.mesh.visible = show > 0.004;
    if (!this.mesh.visible) return;
    this.mesh.position.copy(at);
    this.mesh.rotation.set(
      0,
      Math.atan2(camera.position.x - at.x, camera.position.z - at.z) * 0.5,
      0,
    );
    this.mesh.scale.setScalar(height);
    const u = this.mesh.material.uniforms;
    (u['uColour']?.value as Color).copy(colour);
    const s = u['uShow'];
    if (s) s.value = show;
  }
}
