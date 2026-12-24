import {
  Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  MeshPhysicalMaterial,
  Quaternion,
  Vector3,
} from 'three';

const COUNT = 110;
const UP = new Vector3(0, 1, 0);

/** Slip thrown out when the lump hits the wheel. Drops fly, stretch with their speed, and stay where they land. */
export class Drops {
  readonly mesh: InstancedMesh;
  private readonly p: Vector3[] = [];
  private readonly v: Vector3[] = [];
  private readonly size = new Float32Array(COUNT);
  /** Below zero in the air; seconds since landing after that. */
  private readonly down = new Float32Array(COUNT);
  private next = 0;
  private readonly m = new Matrix4();
  private readonly q = new Quaternion();
  private readonly s = new Vector3();
  private readonly dir = new Vector3();

  constructor() {
    this.mesh = new InstancedMesh(
      new IcosahedronGeometry(1, 2),
      new MeshPhysicalMaterial({
        color: new Color('#94806a'),
        roughness: 0.3,
        clearcoat: 0.8,
        clearcoatRoughness: 0.1,
      }),
      COUNT,
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    for (let i = 0; i < COUNT; i++) {
      this.p.push(new Vector3());
      this.v.push(new Vector3());
    }
  }

  burst(radius: number): void {
    (this.mesh.material as MeshPhysicalMaterial).color.set('#94806a');
    for (let i = 0; i < COUNT; i++) {
      const a = Math.random() * Math.PI * 2;
      const fast = Math.random() ** 2;
      const out = 0.55 + fast * 1.5;
      this.p[i]?.set(Math.cos(a) * radius, 0.004, Math.sin(a) * radius);
      this.v[i]?.set(
        Math.cos(a) * out,
        0.35 + Math.random() * 1.1 * (0.5 + fast),
        Math.sin(a) * out,
      );
      this.size[i] = 0.0011 + Math.random() ** 4 * 0.0052;
      this.down[i] = -1;
    }
    this.mesh.visible = true;
  }

  /** One drop knocked off the lip by what is poured over it. */
  spit(x: number, y: number, z: number, mud: Color): void {
    const i = (this.next = (this.next + 1) % COUNT);
    const out = Math.atan2(x, z) + (Math.random() - 0.5) * 1.9;
    const fast = 0.12 + Math.random() ** 2 * 0.5;
    this.p[i]?.set(x, y, z);
    this.v[i]?.set(Math.sin(out) * fast, 0.25 + Math.random() * 0.6, Math.cos(out) * fast);
    this.size[i] = 0.0008 + Math.random() ** 3 * 0.0022;
    this.down[i] = -1;
    (this.mesh.material as MeshPhysicalMaterial).color.copy(mud);
    this.mesh.visible = true;
  }

  /** Returns false once nothing moves any more. */
  step(dt: number): boolean {
    if (!this.mesh.visible) return false;
    let alive = false;
    for (let i = 0; i < COUNT; i++) {
      const p = this.p[i];
      const v = this.v[i];
      let r = this.size[i] ?? 0;
      const rest = this.down[i] ?? 0;
      if (!p || !v) continue;
      if (rest < 0) {
        v.y -= 9.8 * dt;
        p.addScaledVector(v, dt);
        const far = Math.hypot(p.x, p.z);
        if (p.y <= 0.001 && v.y < 0 && far < 0.15 && p.y > -0.03) {
          p.y = 0.0006;
          this.down[i] = 0;
        } else if (p.y < -0.12) this.down[i] = 9;
        alive = true;
      } else if (rest < 1.4) {
        // The wheel drinks it: a flat spot that sinks into the slip already lying there.
        this.down[i] = rest + dt;
        alive = true;
      }
      const flat = (this.down[i] ?? 0) >= 0;
      if (flat) {
        r *= Math.max(0, 1 - (this.down[i] ?? 0) / 1.4);
        this.q.identity();
        this.s.set(r * 1.7, r * 0.3, r * 1.7);
      } else {
        const speed = v.length();
        this.q.setFromUnitVectors(UP, this.dir.copy(v).multiplyScalar(1 / Math.max(speed, 1e-4)));
        const long = 1 + speed * 0.75;
        this.s.set(r / Math.sqrt(long), r * long, r / Math.sqrt(long));
      }
      this.mesh.setMatrixAt(i, this.m.compose(p, this.q, this.s));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (!alive) this.mesh.visible = false;
    return alive;
  }

  end(): void {
    this.mesh.visible = false;
  }
}
