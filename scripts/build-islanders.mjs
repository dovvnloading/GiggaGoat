// node scripts/build-islanders.mjs <id> <original GLB> [work folder]   (Python + Pillow, NumPy and SciPy for skinning and maps)
// Rebuilds one of the island's real people from the original model. The original skin is kept whole: every
// detail level is cut straight from the source mesh, shares one set of vertices, and the shape that the
// lighter mesh can't carry is baked into the normal map from the full model.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { MeshoptSimplifier as opt } from 'meshoptimizer';

const [id, source, work = 'node_modules/.cache/islanders'] = process.argv.slice(2);
/** Triangles for a chat and for the street, both in the original skin and sharing one set of corners. */
const CLOSE = 48000, STREET = 24000;
/** For across town and for shadows. A figure is then smaller on screen than its own mesh is fine, so it is painted corner by corner and needs no skin. */
const PAINTED = [['far', 5000]];
mkdirSync(work, { recursive: true });
const file = readFileSync(source), end = 20 + file.readUInt32LE(12), src = JSON.parse(file.subarray(20, end));
const read = (index, Type) => { const { byteOffset = 0, byteLength } = src.bufferViews[index], at = file.byteOffset + end + 8 + byteOffset; return new Type(file.buffer.slice(at, at + byteLength)); };
const prim = src.meshes[0].primitives[0], of = (i, Type) => read(src.accessors[i].bufferView, Type);
const pos = of(prim.attributes.POSITION, Float32Array), normal = of(prim.attributes.NORMAL, Float32Array), uv = of(prim.attributes.TEXCOORD_0, Float32Array), full = of(prim.indices, Uint32Array), n = pos.length / 3;

// One unit tall, soles on the ground, facing +Z.
let low = Infinity, high = -Infinity; for (let i = 0; i < n; i++) { low = Math.min(low, pos[i * 3 + 1]); high = Math.max(high, pos[i * 3 + 1]); }
const size = 1 / (high - low); for (let i = 0; i < n; i++) { pos[i * 3] *= size; pos[i * 3 + 1] = (pos[i * 3 + 1] - low) * size; pos[i * 3 + 2] *= size; }

const put = (name, data) => writeFileSync(`${work}/${id}-${name}`, Buffer.from(data.buffer, data.byteOffset, data.byteLength));
const python = (...args) => execFileSync('python', ['-P', 'scripts/islander-bake.py', id, work, ...args], { stdio: 'inherit', env: { ...process.env, OPENBLAS_NUM_THREADS: '2', OMP_NUM_THREADS: '2' } });
put('pos', pos); put('normal', normal); put('uv', uv); put('index', full); src.images.forEach((image, i) => put('image' + i, read(image.bufferView, Uint8Array)));
// What colour every corner of the full model is, so that eyes, lips and stripes survive in the lighter figures.
python('colours'); const tint = readFileSync(`${work}/${id}-tint`);

// Faces and hands are what people look at, so a change there costs three times as much.
await opt.ready; const features = new Float32Array(n * 5);
for (let i = 0; i < n; i++) { const y = pos[i * 3 + 1], x = Math.abs(pos[i * 3]), k = y > .845 && pos[i * 3 + 2] > -.01 ? 3 : y > .82 ? 1.6 : y < .56 && x > .17 ? 1.8 : 1; for (let a = 0; a < 3; a++) features[i * 5 + a] = normal[i * 3 + a] * k; features[i * 5 + 3] = uv[i * 2]; features[i * 5 + 4] = uv[i * 2 + 1]; }
const [cut, error] = opt.simplifyWithAttributes(full, pos, 3, features, 5, [.006, .006, .006, .5, .5], null, CLOSE * 3, .02);
console.log(id, 'close', cut.length / 3, 'triangles, error', error.toFixed(5));
const gather = cut => { const slot = new Map(); for (const i of cut) if (!slot.has(i)) slot.set(i, slot.size); const take = (from, width) => { const out = new Float32Array(slot.size * width); for (const [i, k] of slot) out.set(from.subarray(i * width, i * width + width), k * width); return out; }; return { slot, index: Uint32Array.from(cut, i => slot.get(i)), take, count: slot.size }; };
const [lighter, lighterError] = opt.simplifyWithAttributes(cut, pos, 3, features, 5, [.006, .006, .006, .5, .5], null, STREET * 3, .006);
console.log(id, 'street', lighter.length / 3, 'triangles, error', lighterError.toFixed(5));
const near = gather(cut), { count } = near, indices = near.index, streetIndex = Uint32Array.from(lighter, i => near.slot.get(i)), P = near.take(pos, 3), N = near.take(normal, 3), U = near.take(uv, 2);
// Joined up across the edges of the skin pieces, which would otherwise stop these getting any lighter.
const places = new Map(), join = new Uint32Array(n), kept = []; for (let i = 0; i < n; i++) { const key = pos[i * 3] + ',' + pos[i * 3 + 1] + ',' + pos[i * 3 + 2]; let at = places.get(key); if (at === undefined) { places.set(key, at = kept.length); kept.push(i); } join[i] = at; }
const body = new Float32Array(kept.length * 3), look = new Float32Array(kept.length * 6); kept.forEach((i, k) => { body.set(pos.subarray(i * 3, i * 3 + 3), k * 3); look.set(features.subarray(i * 5, i * 5 + 3), k * 6); const face = pos[i * 3 + 1] > .85 ? 2.5 : 1; for (let a = 0; a < 3; a++) look[k * 6 + 3 + a] = tint[i * 3 + a] / 255 * face; });
let from = Uint32Array.from(full, i => join[i]); const painted = PAINTED.map(([name, triangles]) => {
  const [cut, error] = opt.simplifyWithAttributes(from, body, 3, look, 6, [.003, .003, .003, .03, .03, .03], null, triangles * 3, .05); from = cut;
  console.log(id, name, cut.length / 3, 'triangles, error', error.toFixed(5)); const { index, take } = gather(cut); return { name, index: Uint16Array.from(index), P: take(body, 3) };
});
put('P', P); put('N', N); put('U', U); for (const { name, P } of painted) put(name + 'P', P); put('I0', indices);
python();

const rig = JSON.parse(readFileSync(`${work}/${id}-rig.json`, 'utf8')), J = readFileSync(`${work}/${id}-J`), W = readFileSync(`${work}/${id}-W`);
const views = [], accessors = [], chunks = []; let length = 0;
const pack = data => { const b = Buffer.from(data.buffer, data.byteOffset, data.byteLength), pad = -b.length & 3; views.push({ buffer: 0, byteOffset: length, byteLength: b.length }); chunks.push(b, Buffer.alloc(pad)); length += b.length + pad; return views.length - 1; };
const accessor = (data, componentType, type, size, extra = {}) => accessors.push({ bufferView: pack(data), componentType, type, count: data.length / size, ...extra }) - 1;
const min = [9, 9, 9], max = [-9, -9, -9]; P.forEach((v, i) => { min[i % 3] = Math.min(min[i % 3], v); max[i % 3] = Math.max(max[i % 3], v); });
// Directions fit in four bytes each and weights in four, so the whole figure stays small to download.
const directions = N => { const count = N.length / 3, packed = new Int8Array(count * 4); for (let i = 0; i < count; i++) for (let a = 0; a < 3; a++) packed[i * 4 + a] = Math.round(N[i * 3 + a] * 127); const at = accessors.push({ bufferView: pack(packed), componentType: 5120, normalized: true, type: 'VEC3', count }) - 1; views.at(-1).byteStride = 4; return at; };
const attributes = { POSITION: accessor(P, 5126, 'VEC3', 3, { min, max }), NORMAL: directions(N), TEXCOORD_0: accessor(U, 5126, 'VEC2', 2), JOINTS_0: accessor(J, 5121, 'VEC4', 4), WEIGHTS_0: accessor(W, 5121, 'VEC4', 4, { normalized: true }) };
const nodes = rig.map(({ name, at, parent }) => ({ name, translation: at.map((v, a) => v - (parent < 0 ? 0 : rig[parent].at[a])) }));
rig.forEach(({ parent }, i) => { if (parent >= 0) (nodes[parent].children ??= []).push(i); });
const bind = Float32Array.from(rig.flatMap(({ at: [x, y, z] }) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -x, -y, -z, 1]));
const meshes = [['close', indices], ['street', streetIndex]].map(([name, list]) => ({ name, primitives: [{ attributes, indices: count > 65535 ? accessor(list, 5125, 'SCALAR', 1) : accessor(Uint16Array.from(list), 5123, 'SCALAR', 1), material: 0 }] }));
const floats = name => { const b = readFileSync(`${work}/${id}-${name}`); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }, bytes = name => readFileSync(`${work}/${id}-${name}`);
for (const { name, index, P } of painted) meshes.push({ name, primitives: [{ material: 1, indices: accessor(index, 5123, 'SCALAR', 1), attributes: { POSITION: accessor(P, 5126, 'VEC3', 3, { min, max }), NORMAL: directions(floats(name + 'N')), COLOR_0: accessor(new Uint16Array(floats(name + 'C').map(v => v * 65535)), 5123, 'VEC4', 4, { normalized: true }), JOINTS_0: accessor(bytes(name + 'J'), 5121, 'VEC4', 4), WEIGHTS_0: accessor(bytes(name + 'W'), 5121, 'VEC4', 4, { normalized: true }) } }] });
const skins = [{ skeleton: 0, joints: rig.map((_, i) => i), inverseBindMatrices: accessor(bind, 5126, 'MAT4', 16) }];
meshes.forEach(({ name }, i) => nodes.push({ name, mesh: i, skin: 0 }));
const images = ['base', 'shine', 'shape'].map(name => ({ bufferView: pack(readFileSync(`${work}/${id}-${name}.out`)), mimeType: name === 'base' ? 'image/webp' : 'image/jpeg' }));
const doc = { asset: { version: '2.0', generator: 'Billy Isle, from the original ' + id + ' model' }, scene: 0, scenes: [{ nodes: [0, ...meshes.map((_, i) => rig.length + i)] }], nodes, meshes, skins, accessors, bufferViews: views,
  materials: [{ name: id + ' skin', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicRoughnessTexture: { index: 1 }, metallicFactor: 1, roughnessFactor: 1 }, normalTexture: { index: 2 } }, { name: id + ' from a distance', pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: .8 } }],
  extensionsUsed: ['EXT_texture_webp'], extensionsRequired: ['EXT_texture_webp'],
  textures: images.map((_, i) => i ? { sampler: 0, source: i } : { sampler: 0, extensions: { EXT_texture_webp: { source: 0 } } }), samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }], images, buffers: [{ byteLength: length }] };
const json = Buffer.from(JSON.stringify(doc)), padded = Buffer.concat([json, Buffer.alloc(-json.length & 3, 32)]), words = (...v) => Buffer.from(Uint32Array.from(v).buffer);
const glb = Buffer.concat([words(0x46546c67, 2, 28 + padded.length + length, padded.length, 0x4e4f534a), padded, words(length, 0x004e4942), ...chunks]);
writeFileSync(`public/assets/islanders/${id}.glb`, glb); console.log(id, count, 'vertices', (glb.length / 1048576).toFixed(2), 'MB');
