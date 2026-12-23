import {
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  Group,
  Mesh,
  type MeshPhysicalMaterial,
  TubeGeometry,
  Vector3,
} from 'three';
import type { Clay } from './clay';
import { ROWS } from './clay';
import {
  ceramic,
  ceramicDepth,
  type CeramicUniforms,
  ceramicUniforms,
  latheGeometry,
} from './ceramic';
import { makePath, type PathTextures, writePath } from './path';

/** One vessel: the visitor's clay, or a copy of it standing beside. */
export class Pot {
  readonly root = new Group();
  readonly u: CeramicUniforms;
  private handle: Mesh<BufferGeometry, MeshPhysicalMaterial> | null = null;
  readonly material: MeshPhysicalMaterial;
  foot = 0.04;

  constructor(
    geometry: BufferGeometry,
    readonly path: PathTextures = makePath(),
  ) {
    this.u = ceramicUniforms(path);
    this.material = ceramic(this.u);
    const body = new Mesh(geometry, this.material);
    body.customDepthMaterial = ceramicDepth(this.u);
    body.castShadow = body.receiveShadow = true;
    body.frustumCulled = false;
    this.root.add(body);
  }

  shape(c: Clay, jug: boolean): void {
    writePath(c, this.path);
    this.foot = c.r[0] ?? 0.04;
    this.strap(c, jug);
  }

  /** Follows a clay already written into the shared textures. */
  follow(c: Clay, jug: boolean): void {
    this.foot = c.r[0] ?? 0.04;
    this.strap(c, jug);
  }

  private strap(c: Clay, jug: boolean): void {
    if (this.handle) this.handle.visible = jug;
    if (!jug) return;
    const geometry = strapGeometry(c);
    if (this.handle) {
      this.handle.geometry.dispose();
      this.handle.geometry = geometry;
      return;
    }
    this.handle = new Mesh(geometry, ceramic(this.u, { strap: true }));
    this.handle.castShadow = this.handle.receiveShadow = true;
    this.root.add(this.handle);
  }
}

export const potGeometry = (phone: boolean): BufferGeometry => latheGeometry(phone ? 128 : 192);

/** The pulled handle: a flat strap that leaves the neck, hangs, and is thumbed onto the belly. */
function strapGeometry(c: Clay): BufferGeometry {
  const row = (t: number) => Math.round(t * (ROWS - 1));
  const p = (t: number, out: number, up = 0) =>
    new Vector3((c.r[row(t)] ?? 0.04) + out, (c.z[row(t)] ?? 0) + up, 0);
  const h = c.z[ROWS - 1] ?? 0.13;
  const reach = Math.min(0.044, h * 0.3);
  const curve = new CatmullRomCurve3([
    p(0.93, -0.003),
    p(0.95, reach * 0.45, 0.006),
    p(0.88, reach * 1.02),
    p(0.72, reach * 1.12),
    p(0.55, reach * 0.5),
    p(0.42, 0.004),
    p(0.38, -0.004),
  ]);
  const g = new TubeGeometry(curve, 48, 1, 16, false);
  const pos = g.getAttribute('position');
  const nor = g.getAttribute('normal');
  const uv = g.getAttribute('uv') as BufferAttribute;
  const v = new Vector3();
  const n = new Vector3();
  const centre = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / 17) / 48;
    curve.getPointAt(t, centre);
    v.fromBufferAttribute(pos, i).sub(centre);
    const end = 1 + 0.55 * Math.max(0, 1 - Math.min(t, 1 - t) / 0.12) ** 2;
    const wide = 0.0098 * end;
    const flat = 0.0042 * end;
    const side = v.z;
    v.z = 0;
    n.set(v.x / flat, v.y / flat, side / wide).normalize();
    v.multiplyScalar(flat);
    // A thumb groove down the back of the strap.
    v.multiplyScalar(1 - 0.35 * Math.exp(-((side / 0.35) ** 2)));
    v.z = side * wide;
    v.add(centre);
    pos.setXYZ(i, v.x, v.y, v.z);
    nor.setXYZ(i, n.x, n.y, n.z);
    uv.setX(i, h);
  }
  return g;
}
