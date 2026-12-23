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
  const pos = accessor(prim.attributes.POSITION);
  if (node.name === 'door' || node.name === 'plug')
    seatSpyhole(node.name, pos.data, accessor(prim.indices).data);
  const nor = accessor(prim.attributes.NORMAL).data;
  const col = accessor(prim.attributes.COLOR_0).data;
  const uv = prim.attributes.TEXCOORD_0 === undefined ? null : accessor(prim.attributes.TEXCOORD_0);
  const index = Uint32Array.from(accessor(prim.indices).data);
  const ao = uv
    ? occlusion(node.name === 'door' ? maps.door : maps.chamber, uv.data, index, pos.count)
    : null;
  const bend = prim.targets ? accessor(prim.targets[0].POSITION).data : null;
  const stride = bend ? 24 : 16;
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
      if (bend) i16[h + 8 + k] = quant(bend[v * 3 + k]);
    }
    u8[b + 15] = Math.round((ao ? ao[v] : 1) * 255);
  }
  const [remap, unique] = MeshoptEncoder.reorderMesh(index, true, true);
  const ordered = new Uint8Array(unique * stride);
  for (let v = 0; v < pos.count; v++)
    if (remap[v] !== 0xffffffff)
      ordered.set(u8.subarray(v * stride, (v + 1) * stride), remap[v] * stride);
  parts.push({
    name: node.name,
    material: gltf.materials[prim.material].name,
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
