// Packs art/kiln.glb into public/models/kiln.bin: quantised vertices, baked occlusion moved from
// the two 2K maps into the vertices (one brick face is smaller than a texel's worth of detail on
// screen, and this way the kiln costs no texture memory), meshopt streams, one small JSON header.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder } from 'meshoptimizer/encoder';

await MeshoptEncoder.ready;
const root = new URL('..', import.meta.url).pathname;
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg';
const glb = readFileSync(`${root}art/kiln.glb`);
const jsonLength = glb.readUInt32LE(12);
const gltf = JSON.parse(glb.subarray(20, 20 + jsonLength).toString());
const bin = glb.subarray(28 + jsonLength);

const grey = (file, size) => ({
  size,
  data: execFileSync(
    ffmpeg,
    ['-v', 'error', '-i', `${root}art/${file}`, '-f', 'rawvideo', '-pix_fmt', 'gray', '-'],
    { maxBuffer: 1 << 26 },
  ),
});
const maps = { chamber: grey('chamber-ao.png', 2048), door: grey('door-ao.png', 1024) };

function accessor(index) {
  const a = gltf.accessors[index];
  const view = gltf.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type];
  const T = { 5126: Float32Array, 5123: Uint16Array, 5125: Uint32Array }[a.componentType];
  const start = (view.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const copy = bin.buffer.slice(
    bin.byteOffset + start,
    bin.byteOffset + start + a.count * n * T.BYTES_PER_ELEMENT,
  );
  return { data: new T(copy), n, count: a.count };
}

/** Occlusion per vertex, read a little inside the face so the island's dark margin is not picked up. */
function occlusion(map, uv, index, count) {
  const cu = new Float32Array(count * 2);
  const hits = new Float32Array(count);
  for (let t = 0; t < index.length; t += 3) {
    const [a, b, c] = [index[t], index[t + 1], index[t + 2]];
    const mu = (uv[a * 2] + uv[b * 2] + uv[c * 2]) / 3;
    const mv = (uv[a * 2 + 1] + uv[b * 2 + 1] + uv[c * 2 + 1]) / 3;
    for (const v of [a, b, c]) {
      cu[v * 2] += mu;
      cu[v * 2 + 1] += mv;
      hits[v]++;
    }
  }
  return Array.from({ length: count }, (_, v) => {
    const u = uv[v * 2] * 0.6 + (cu[v * 2] / hits[v]) * 0.4;
    const w = uv[v * 2 + 1] * 0.6 + (cu[v * 2 + 1] / hits[v]) * 0.4;
    let sum = 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const x = Math.min(map.size - 1, Math.max(0, Math.round(u * map.size) + dx));
        const y = Math.min(map.size - 1, Math.max(0, Math.round(w * map.size) + dy));
        sum += map.data[y * map.size + x];
      }
    return sum / 9 / 255;
  });
}

/** Vertex lists of the separate solids in a mesh: faces are split at hard edges, so weld by position. */
function solids(p, index) {
  const ids = new Map();
  const weld = Array.from({ length: p.length / 3 }, (_, v) => {
    const key = [0, 1, 2].map((k) => p[v * 3 + k].toFixed(4)).join();
    if (!ids.has(key)) ids.set(key, ids.size);
    return ids.get(key);
  });
  const up = Array.from({ length: ids.size }, (_, i) => i);
  const find = (i) => (up[i] === i ? i : (up[i] = find(up[i])));
  for (let t = 0; t < index.length; t += 3)
    for (const o of [1, 2]) up[find(weld[index[t]])] = find(weld[index[t + o]]);
  const out = new Map();
  weld.forEach((w, v) => {
    const r = find(w);
    if (!out.has(r)) out.set(r, []);
    out.get(r).push(v);
  });
  return [...out.values()];
}

/**
 * In the Blender file the two half bricks beside the spyhole sit half a course too high.
 * The left one is laid into its course and widened up to the hole; the right one only doubled its
 * neighbour, so it is folded away inside it. The plug follows the hole.
 */
function seatSpyhole(name, p, index) {
  const course = [0.956, 1.022];
  const lay = (list, x0, x1) => {
    const lo = [Infinity, Infinity];
    const hi = [-Infinity, -Infinity];
    for (const v of list)
      for (const k of [0, 1]) {
        lo[k] = Math.min(lo[k], p[v * 3 + k]);
        hi[k] = Math.max(hi[k], p[v * 3 + k]);
      }
    for (const v of list) {
      p[v * 3] = x0 + ((p[v * 3] - lo[0]) / (hi[0] - lo[0])) * (x1 - x0);
      p[v * 3 + 1] =
        course[0] + ((p[v * 3 + 1] - lo[1]) / (hi[1] - lo[1])) * (course[1] - course[0]);
    }
  };
  for (const list of solids(p, index)) {
    const x = list.reduce((sum, v) => sum + p[v * 3], 0) / list.length;
    const y = list.reduce((sum, v) => sum + p[v * 3 + 1], 0) / list.length;
    if (name === 'plug') lay(list, 0.849, 0.927);
    else if (Math.abs(y - 1.02) < 0.005 && Math.abs(x - 0.8025) < 0.005) lay(list, 0.699, 0.845);
    else if (Math.abs(y - 1.02) < 0.005 && Math.abs(x - 0.9575) < 0.005)
      for (const v of list) p.set([1.04, 0.989, 0], v * 3);
  }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((x) => x / l);
};
const luck = (n) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Gives every face of every brick its own picture from art/brick.py: six long faces and two short
 * ones, each with its own chipped arrises, turned round by chance. A brick is measured in its own
 * axes, because the arch and the warped courses do not follow the room's.
 */
function dress(p, nor, index) {
  const uv = new Uint16Array((p.length / 3) * 2);
  const at = (v) => [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]];
  const minus = (a, b) => a.map((x, k) => x - b[k]);
  const lists = solids(p, index);
  const owner = new Int32Array(p.length / 3);
  lists.forEach((list, i) => list.forEach((v) => (owner[v] = i)));
  const faces = lists.map(() => []);
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]];
    const [a, b, c] = tri.map(at);
    const n = cross(minus(b, a), minus(c, a));
    faces[owner[tri[0]]].push({ tri, n: unit(n), area: Math.hypot(...n) });
  }
  faces.forEach((list, id) => {
    const axes = [];
    const best = (skip) => {
      let top = null;
      let most = 0;
      for (const f of list) {
        if (skip.some((s) => Math.abs(dot(s, f.n)) > 0.2)) continue;
        const sum = list.reduce((q, g) => q + (Math.abs(dot(g.n, f.n)) > 0.98 ? g.area : 0), 0);
        if (sum > most) [most, top] = [sum, f.n];
      }
      return top;
    };
    axes.push(best([]) ?? [1, 0, 0]);
    axes.push(best(axes) ?? [0, 1, 0]);
    axes.push(unit(cross(axes[0], axes[1])));
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const v of lists[id])
      axes.forEach((x, k) => {
        const d = dot(x, at(v));
        lo[k] = Math.min(lo[k], d);
        hi[k] = Math.max(hi[k], d);
      });
    for (const f of list) {
      const lean = axes.map((x) => dot(x, f.n));
      const k = lean.reduce((m, x, i) => (Math.abs(x) > Math.abs(lean[m]) ? i : m), 0);
      const side = lean[k] > 0 ? 1 : 0;
      const [i, j] = [(k + 1) % 3, (k + 2) % 3];
      const [long, short] = hi[i] - lo[i] > hi[j] - lo[j] ? [i, j] : [j, i];
      const seed = id * 6 + k * 2 + side;
      const whole = hi[long] - lo[long] > 0.15;
      const pick = Math.floor(luck(seed) * (whole ? 6 : 2));
      const box = whole
        ? [0, (pick * 294) / 2048, 1, 294 / 2048]
        : [pick * 0.5, 1764 / 2048, 0.5, 284 / 2048];
      for (const v of f.tri) {
        const q = [long, short].map((m, n) => {
          const x = (dot(axes[m], at(v)) - lo[m]) / (hi[m] - lo[m]);
          const turned = luck(seed + 1000 * (n + 1)) > 0.5 ? 1 - x : x;
          // Never quite to the border of the picture: its neighbour in the sheet would show through.
          return 0.006 + Math.min(1, Math.max(0, turned)) * 0.988;
        });
        uv[v * 2] = Math.round((box[0] + q[0] * box[2]) * 65535);
        uv[v * 2 + 1] = Math.round((box[1] + q[1] * box[3]) * 65535);
        axes[k].forEach((x, m) => (nor[v * 3 + m] = side ? x : -x));
      }
    }
  });
  return uv;
}

/**
 * Some bricks left Blender inside out: their faces look into the clay, so the wall was never drawn and
 * the mortar behind it stood in for it. A solid with a negative volume is turned the right way round.
 */
function rightSideOut(p, nor, index) {
  const owner = new Int32Array(p.length / 3);
  const lists = solids(p, index);
  lists.forEach((list, i) => list.forEach((v) => (owner[v] = i)));
  const volume = new Float64Array(lists.length);
  const at = (v) => {
    const o = lists[owner[v]][0];
    return [0, 1, 2].map((k) => p[v * 3 + k] - p[o * 3 + k]);
  };
  for (let t = 0; t < index.length; t += 3)
    volume[owner[index[t]]] += dot(at(index[t]), cross(at(index[t + 1]), at(index[t + 2])));
  const turned = new Uint8Array(p.length / 3);
  for (let t = 0; t < index.length; t += 3)
    if (volume[owner[index[t]]] < -1e-9)
      [index[t + 1], index[t + 2]] = [index[t + 2], index[t + 1]];
  for (let v = 0; v < turned.length; v++)
    if (volume[owner[v]] < -1e-9) {
      turned[v] = 1;
      for (const k of [0, 1, 2]) nor[v * 3 + k] *= -1;
    }
  return turned;
}

/** What the baked map cannot say about a face it saw from the wrong side: corners are darker. */
const corner = (x, y, z) => {
  if (z > -0.02) return 0.9;
  const d = Math.min(
    Math.abs(x) > 0.82 ? 1 : 0.83 - Math.abs(x),
    z < -0.9 ? 1 : z + 0.92,
    y + 0.02,
  );
  return 0.93 - 0.5 * Math.exp(-Math.max(0, d) / 0.09) - 0.25 * Math.max(0, y - 0.9);
};

/** A body with rounded edges: cast shelves, extruded posts. `cuts` are divisions along each side. */
function rounded(out, c, size, r, cuts, wobble = () => 0) {
  const half = size.map((x) => x / 2);
  const steps = half.map((h, k) => {
    const s = [];
    for (let i = 0; i <= 3; i++) s.push(-h + r * (1 - Math.cos((i / 3) * (Math.PI / 2))));
    for (let i = 1; i < cuts[k]; i++) s.push(-h + r + ((2 * h - 2 * r) * i) / cuts[k]);
    for (let i = 3; i >= 0; i--) s.push(h - r * (1 - Math.cos((i / 3) * (Math.PI / 2))));
    return s;
  });
  for (let k = 0; k < 3; k++)
    for (const side of [-1, 1]) {
      const [i, j] = [(k + 1) % 3, (k + 2) % 3];
      const base = out.p.length / 3;
      for (const a of steps[i])
        for (const b of steps[j]) {
          const q = [0, 0, 0];
          q[k] = half[k] * side;
          q[i] = a;
          q[j] = b;
          const core = q.map((x, m) => Math.min(half[m] - r, Math.max(-half[m] + r, x)));
          const n = unit(q.map((x, m) => x - core[m]));
          const w = wobble(q);
          q.forEach((_, m) => {
            out.p.push(c[m] + core[m] + n[m] * (r + w));
            out.n.push(n[m]);
          });
        }
      const row = steps[j].length;
      for (let a = 0; a < steps[i].length - 1; a++)
        for (let b = 0; b < row - 1; b++) {
          const v = base + a * row + b;
          const quad = [v, v + row, v + 1, v + 1, v + row, v + row + 1];
          out.i.push(...(side > 0 ? quad : quad.reverse()));
        }
    }
}

/** A pinch of alumina clay squashed between a post and the shelf it carries. */
function wad(out, x, y, z, r, h, seed) {
  const base = out.p.length / 3;
  const [rows, turns] = [6, 14];
  for (let i = 0; i <= rows; i++)
    for (let j = 0; j <= turns; j++) {
      const a = (i / rows) * Math.PI;
      const b = (j / turns) * 2 * Math.PI;
      const lump = 1 + 0.12 * Math.sin(b * 2 + seed) + 0.07 * Math.sin(b * 3 + seed * 3);
      const n = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
      out.p.push(
        x + n[0] * r * lump,
        y + Math.sign(n[1]) * Math.abs(n[1]) ** 0.6 * h * 0.5,
        z + n[2] * r * lump,
      );
      out.n.push(...unit([n[0] / r, n[1] / h, n[2] / r]));
    }
  for (let i = 0; i < rows; i++)
    for (let j = 0; j < turns; j++) {
      const v = base + i * (turns + 1) + j;
      out.i.push(v, v + 1, v + turns + 1, v + 1, v + turns + 2, v + turns + 1);
    }
}

/** Shelves and posts are made again here: in the Blender file they are cut with a knife. */
function furniture(name, p, index) {
  const out = { p: [], n: [], i: [] };
  const boxes = solids(p, index).map((list) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (const v of list)
      for (const k of [0, 1, 2]) {
        lo[k] = Math.min(lo[k], p[v * 3 + k]);
        hi[k] = Math.max(hi[k], p[v * 3 + k]);
      }
    return { c: lo.map((x, k) => (x + hi[k]) / 2), s: lo.map((x, k) => hi[k] - x) };
  });
  boxes.forEach(({ c, s }, id) => {
    if (name.startsWith('shelf')) {
      const own = id * 3 + c[1] * 10;
      rounded(out, c, s, 0.0042, [36, 1, 36], (q) => {
        // Years of loading have rubbed the rim uneven; the top stays flat, pots stand on it.
        const rim = Math.max(Math.abs(q[0]) - s[0] / 2, Math.abs(q[2]) - s[2] / 2) > -0.006 ? 1 : 0;
        const run = q[0] * 61 + q[2] * 47;
        return rim * 0.0005 * (Math.sin(run + own) + Math.sin(run * 2.3 + own * 2) - 1);
      });
      return;
    }
    const gap = 0.0055;
    rounded(
      out,
      [c[0], c[1] - gap / 2, c[2]],
      [s[0], s[1] - gap, s[2]],
      0.0052,
      [1, 8, 1],
      (q) => 0.0004 * Math.sin(q[1] * 31 + id),
    );
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * 2 * Math.PI + luck(id * 3 + k);
      wad(
        out,
        c[0] + Math.cos(a) * 0.0125,
        c[1] + s[1] / 2 - gap / 2,
        c[2] + Math.sin(a) * 0.0125,
        0.0088,
        gap * 1.25,
        id * 5 + k,
      );
    }
  });
  return out;
}

const RANGE = 2.4;
const chunks = [];
let offset = 0;
const push = (bytes) => {
  const at = offset;
  const pad = (4 - (bytes.length % 4)) % 4;
  chunks.push(bytes, new Uint8Array(pad));
  offset += bytes.length + pad;
  return [at, bytes.length];
};

const parts = [];
for (const node of gltf.nodes) {
  if (node.mesh === undefined) continue;
  const prim = gltf.meshes[node.mesh].primitives[0];
  let pos = accessor(prim.attributes.POSITION);
  if (node.name === 'door' || node.name === 'plug')
    seatSpyhole(node.name, pos.data, accessor(prim.indices).data);
  let nor = Float32Array.from(accessor(prim.attributes.NORMAL).data);
  let col = accessor(prim.attributes.COLOR_0).data;
  const uv = prim.attributes.TEXCOORD_0 === undefined ? null : accessor(prim.attributes.TEXCOORD_0);
  let index = Uint32Array.from(accessor(prim.indices).data);
  const kind = gltf.materials[prim.material].name;
  const ao = uv
    ? occlusion(node.name === 'door' ? maps.door : maps.chamber, uv.data, index, pos.count)
    : null;
  if (kind === 'shelf' || kind === 'prop') {
    const made = furniture(node.name, pos.data, index);
    pos = { data: Float32Array.from(made.p), count: made.p.length / 3 };
    nor = Float32Array.from(made.n);
    index = Uint32Array.from(made.i);
    col = new Float32Array(pos.count * 4).fill(62000);
  }
  if (kind === 'brick') {
    const turned = rightSideOut(pos.data, nor, index);
    const n = turned.reduce((a, b) => a + b, 0);
    if (n) console.log(node.name, 'was inside out:', n, 'of', turned.length, 'vertices');
    if (ao)
      turned.forEach((yes, v) => {
        if (yes) ao[v] = corner(pos.data[v * 3], pos.data[v * 3 + 1], pos.data[v * 3 + 2]);
      });
  }
  const skin = kind === 'brick' ? dress(pos.data, nor, index) : null;
  const stride = skin ? 20 : 16;
  const raw = new ArrayBuffer(pos.count * stride);
  const i16 = new Int16Array(raw);
  const i8 = new Int8Array(raw);
  const u8 = new Uint8Array(raw);
  const quant = (x) => Math.round((x / RANGE) * 32767);
  for (let v = 0; v < pos.count; v++) {
    const h = (v * stride) / 2;
    const b = v * stride;
    for (let k = 0; k < 3; k++) {
      i16[h + k] = quant(pos.data[v * 3 + k]);
      i8[b + 8 + k] = Math.round(nor[v * 3 + k] * 127);
      u8[b + 12 + k] = Math.round((Math.min(1.1, col[v * 4 + k] / 65535) / 1.1) * 255);
    }
    u8[b + 15] = Math.round((ao ? ao[v] : 1) * 255);
    if (skin) new Uint16Array(raw, b + 16, 2).set(skin.subarray(v * 2, v * 2 + 2));
  }
  const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
  const ordered = new Uint8Array(unique * stride);
  for (let v = 0; v < pos.count; v++)
    if (remap[v] !== 0xffffffff)
      ordered.set(u8.subarray(v * stride, (v + 1) * stride), remap[v] * stride);
  parts.push({
    name: node.name,
    material: kind,
    at: node.translation ?? [0, 0, 0],
    vertices: unique,
    indices: index.length,
    stride,
    v: push(MeshoptEncoder.encodeVertexBuffer(ordered, unique, stride)),
    i: push(MeshoptEncoder.encodeIndexBuffer(new Uint8Array(index.buffer), index.length, 4)),
  });
}
const header = new TextEncoder().encode(JSON.stringify({ range: RANGE, parts }));
const pad = (4 - (header.length % 4)) % 4;
const out = Buffer.concat([
  Buffer.from(Uint32Array.of(header.length + pad).buffer),
  header,
  Buffer.alloc(pad, 32),
  ...chunks,
]);
writeFileSync(`${root}public/models/kiln.bin`, out);
console.log(`kiln.bin ${Math.round(out.length / 1024)} KB, ${parts.length} parts`);
