import { BufferAttribute, BufferGeometry } from 'three';

/** Corners in one brick of the model. */
const CORNERS = 72;
/** Where the face of the kiln ends and the floor before it begins, and from one row of bricks to the next, m. */
const FACE = 0.1195;
const ROW = 0.1173;

interface Part {
  position: Int16Array;
  normal: Int8Array;
  tone: Uint8Array;
  skin: Uint16Array;
  index: Uint32Array;
}

/**
 * The brick goes on in front of the kiln. The model ends at its face, and when the lens steps back to
 * show the whole load, everything before the face was a black hole. Bricks that are already there are
 * laid once more towards the lens: rows of the floor, and the two side walls as they are.
 */
export function porch(part: 'floor' | 'walls', b: Part, range: number): BufferGeometry {
  const metres = range / 32767;
  const bricks = b.position.length / 4 / CORNERS;
  const faces = new Map<number, number[]>();
  for (const v of b.index) {
    const id = Math.floor(v / CORNERS);
    const list = faces.get(id);
    if (list) list.push(v - id * CORNERS);
    else faces.set(id, [v - id * CORNERS]);
  }
  const box = (id: number) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let i = id * CORNERS; i < (id + 1) * CORNERS; i++)
      for (let k = 0; k < 3; k++) {
        const v = (b.position[i * 4 + k] ?? 0) * metres;
        lo[k] = Math.min(lo[k] ?? 0, v);
        hi[k] = Math.max(hi[k] ?? 0, v);
      }
    return { lo, hi } as { lo: [number, number, number]; hi: [number, number, number] };
  };
  const position: number[] = [];
  const normal: number[] = [];
  const tone: number[] = [];
  const skin: number[] = [];
  const index: number[] = [];
  const lay = (id: number, along: number, n: number) => {
    const next = position.length / 3;
    for (let i = id * CORNERS; i < (id + 1) * CORNERS; i++) {
      for (let k = 0; k < 3; k++) {
        position.push((b.position[i * 4 + k] ?? 0) / 32767 + (k === 2 ? along / range : 0));
        normal.push(b.normal[i * 4 + k] ?? 0);
      }
      normal.push(0);
      // Its own colour, and on the floor none of the shade of a shelf that is not here.
      tone.push(Math.max(0, (b.tone[i * 4] ?? 0) - (n % 5)));
      tone.push(b.tone[i * 4 + 1] ?? 0, b.tone[i * 4 + 2] ?? 0);
      tone.push(part === 'floor' ? 236 : (b.tone[i * 4 + 3] ?? 0));
      skin.push(b.skin[i * 2] ?? 0, b.skin[i * 2 + 1] ?? 0);
    }
    for (const v of faces.get(id) ?? []) index.push(v + next);
  };
  const all = Array.from({ length: bricks }, (_, id) => ({ id, ...box(id) }));
  if (part === 'floor') {
    // Of the eight rows inside, the four that are not broken for the burners.
    const rows = [3, 0, 7, 4].map((r) => ({
      back: 0.116 + ROW * r,
      ids: all.filter(
        ({ lo, hi }) => hi[1] < 0.004 && hi[0] < 0.84 && Math.abs(lo[2] + 0.116 + ROW * r) < 0.02,
      ),
    }));
    for (let n = 0; n < 36; n++) {
      const row = rows[n % 4];
      for (const { id } of row?.ids ?? []) lay(id, FACE + n * ROW + (row?.back ?? 0), n * 3 + id);
    }
  } else {
    const side = all.filter(({ lo, hi }) => (hi[0] < -0.8 || lo[0] > 0.8) && hi[2] > -0.9);
    for (let n = 0; n < 2; n++) for (const { id } of side) lay(id, 1.0395 + n * 0.922, id + n);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3));
  g.setAttribute('normal', new BufferAttribute(new Int8Array(normal), 4, true));
  g.setAttribute('aTone', new BufferAttribute(new Uint8Array(tone), 4, true));
  g.setAttribute('aSkin', new BufferAttribute(new Uint16Array(skin), 2, true));
  g.setIndex(index);
  return g;
}
