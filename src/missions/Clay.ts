import * as T from 'three';
import { FINISH_ID, type Finish } from './finish';
import { remember, type Patch } from './Lighter';

export type V3 = readonly [number, number, number];
export type Tint = T.Color | ((t: number, angle: number, at: T.Vector3) => T.Color);

const hash = (x: number, y: number, z: number): number => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
/** Smooth value noise, 0–1. */
export function noise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = (v: number): number => v * v * (3 - 2 * v);
  const u = f(x - i), v = f(y - j), w = f(z - k), mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const face = (q: number): number => mix(mix(hash(i, j, q), hash(i + 1, j, q), u), mix(hash(i, j + 1, q), hash(i + 1, j + 1, q), u), v);
  return mix(face(k), face(k + 1), w);
}
/** A smooth curve through evenly spaced numbers. */
export function along(values: readonly number[], t: number): number {
  const f = Math.min(.99999, Math.max(0, t)) * (values.length - 1), i = Math.floor(f), s = f - i;
  const a = values[Math.max(0, i - 1)]!, b = values[i]!, c = values[i + 1]!, d = values[Math.min(values.length - 1, i + 2)]!;
  return Math.max(0, b + .5 * s * (c - a + s * (2 * a - 5 * b + 4 * c - d + s * (3 * (b - c) + d - a))));
}
export const bell = (distance: number, width: number): number => Math.exp(-distance * distance / (width * width));

/** Eases from 0 at `from` to 1 at `to`, which may run downwards. */
export const ramp = (x: number, from: number, to: number): number => { const t = Math.min(1, Math.max(0, (x - from) / (to - from))); return t * t * (3 - 2 * t); };

export interface LoftOptions {
  rings?: number; sides?: number;
  /** Which way is sideways along the whole path. It must not run along the path itself. */
  side?: V3;
  /** Share of the length used to round off each end. */
  caps?: readonly [number, number];
  /** Multiplies the radius. */
  bump?: (t: number, angle: number) => number;
}
/** Sculpts dense smooth surfaces with their own colour and finish at every point, and merges them into one mesh. */
export class Clay {
  /** How finely curves are cut while something is being made. 1 is close-up quality. */
  private static fineness = 1;
  /** Make something with fewer triangles, for small things and for seeing from far away. */
  static get share(): number { return Clay.fineness; }
  static at<R>(fineness: number, make: () => R): R {
    const was = Clay.fineness; Clay.fineness = fineness;
    try { return make(); } finally { Clay.fineness = was; }
  }
  private static cut(count: number, least: number): number { return count <= least ? count : Math.max(least, Math.round(count * Clay.fineness)); }
  private readonly position: number[] = []; private readonly normal: number[] = []; private readonly color: number[] = [];
  private readonly finish: number[] = []; private readonly index: number[] = []; private readonly patches: Patch[] = [];
  private readonly move = new T.Matrix4();
  /** Everything added from here on is placed by this matrix. */
  place(at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0], scale: V3 | number = 1): this {
    const s = typeof scale === 'number' ? [scale, scale, scale] as const : scale;
    this.move.compose(new T.Vector3(...at), new T.Quaternion().setFromEuler(new T.Euler(...turn)), new T.Vector3(...s));
    return this;
  }
  placeOn(at: T.Vector3, normal: T.Vector3, spin = 0, scale = 1): this {
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), normal).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), spin));
    this.move.compose(at, q, new T.Vector3(scale, scale, scale));
    return this;
  }
  /** `shape(u, v)` runs once round in u and from one end to the other in v. Set `sheet` when the two u edges don't meet. */
  surface(around: number, down: number, shape: (u: number, v: number, out: T.Vector3) => unknown, tint: (u: number, v: number, at: T.Vector3) => T.Color, finish: Finish | ((u: number, v: number) => Finish), sheet = false): this {
    around = Clay.cut(around, 6); down = Clay.cut(down, 4);
    const cols = sheet ? around + 1 : around, p: number[] = [], c: number[] = [], f: number[] = [], index: number[] = [], at = new T.Vector3();
    for (let j = 0; j <= down; j++) for (let i = 0; i < cols; i++) {
      const u = i / around, v = j / down;
      shape(u, v, at); const colour = tint(u, v, at);
      at.applyMatrix4(this.move); p.push(at.x, at.y, at.z); c.push(colour.r, colour.g, colour.b);
      f.push(FINISH_ID[typeof finish === 'string' ? finish : finish(u, v)]);
      if (j < down && i < around) { const a = j * cols + i, b = j * cols + (i + 1) % cols; index.push(a, b, a + cols, b, b + cols, a + cols); }
    }
    // Turn it right side out, whichever way the shape happened to run.
    let volume = 0;
    for (let i = 0; i < index.length; i += 3) {
      const [a, b, d] = [index[i]! * 3, index[i + 1]! * 3, index[i + 2]! * 3], x = p[0]!, y = p[1]!, z = p[2]!;
      const ax = p[a]! - x, ay = p[a + 1]! - y, az = p[a + 2]! - z, bx = p[b]! - x, by = p[b + 1]! - y, bz = p[b + 2]! - z, dx = p[d]! - x, dy = p[d + 1]! - y, dz = p[d + 2]! - z;
      volume += ax * (by * dz - bz * dy) - ay * (bx * dz - bz * dx) + az * (bx * dy - by * dx);
    }
    if (volume < 0) for (let i = 0; i < index.length; i += 3) { const keep = index[i + 1]!; index[i + 1] = index[i + 2]!; index[i + 2] = keep; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setIndex(index); g.computeVertexNormals();
    const n = g.getAttribute('normal').array as Float32Array;
    // Where a ring closes to a point, all of its corners share one direction.
    if (!sheet) for (const j of [0, down]) {
      const start = j * cols * 3; if (Math.hypot(p[start]! - p[start + 3]!, p[start + 1]! - p[start + 4]!, p[start + 2]! - p[start + 5]!) > 1e-4) continue;
      const sum = new T.Vector3(); for (let i = 0; i < cols; i++) sum.add(at.set(n[start + i * 3]!, n[start + i * 3 + 1]!, n[start + i * 3 + 2]!));
      sum.normalize(); for (let i = 0; i < cols; i++) sum.toArray(n, start + i * 3);
    }
    const base = this.position.length / 3; this.patches.push({ start: this.index.length, base, around, down, sheet, flip: volume < 0 });
    for (const v of p) this.position.push(v); for (const v of n) this.normal.push(v); for (const v of c) this.color.push(v);
    for (const v of f) this.finish.push(v); for (const v of index) this.index.push(v + base);
    g.dispose();
    return this;
  }
  /** A tapering limb with an oval section: `wide` runs along `side`, `tall` across it. */
  loft(path: readonly V3[], wide: readonly number[], tall: readonly number[], tint: Tint, finish: Finish, { rings = 28, sides = 20, side = [1, 0, 0], caps = [.06, .06], bump }: LoftOptions = {}): this {
    const curve = new T.CatmullRomCurve3(path.map(p => new T.Vector3(...p))), lead = new T.Vector3(...side), way = new T.Vector3(), up = new T.Vector3(), over = new T.Vector3(), mid = new T.Vector3();
    const spread = (v: number): number => .5 - .5 * Math.cos(v * Math.PI);
    let row = -1;
    return this.surface(sides, rings, (u, v, out) => {
      const t = spread(v), a = u * Math.PI * 2;
      if (v !== row) { row = v; curve.getPoint(t, mid); curve.getTangent(t, way); up.crossVectors(way, lead).normalize(); over.crossVectors(up, way).normalize(); }
      const end = (gap: number, size: number): number => size && gap < size ? Math.sqrt(Math.max(0, 1 - (1 - gap / size) ** 2)) : 1, r = end(t, caps[0]) * end(1 - t, caps[1]) * (bump?.(t, a) ?? 1);
      out.copy(mid).addScaledVector(over, Math.cos(a) * along(wide, t) * r).addScaledVector(up, Math.sin(a) * along(tall, t) * r);
    }, typeof tint === 'function' ? (u, v, at) => tint(spread(v), u * Math.PI * 2, at) : () => tint, finish);
  }
  ball(at: V3, size: V3, tint: T.Color | ((at: T.Vector3) => T.Color), finish: Finish, detail = 28, bump?: (x: number, y: number, z: number) => number): this {
    return this.surface(detail, Math.ceil(detail * .6), (u, v, out) => {
      const a = u * Math.PI * 2, b = v * Math.PI, x = Math.sin(b) * Math.cos(a), y = Math.cos(b), z = Math.sin(b) * Math.sin(a), r = bump?.(x, y, z) ?? 1;
      out.set(at[0] + x * size[0] * r, at[1] + y * size[1] * r, at[2] + z * size[2] * r);
    }, (_, __, p) => typeof tint === 'function' ? tint(p) : tint, finish);
  }
  /** Take in any ready-made shape that has normals. */
  mesh(g: T.BufferGeometry, tint: T.Color | ((at: T.Vector3, normal: T.Vector3) => T.Color), finish: Finish): this {
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), base = this.position.length / 3, at = new T.Vector3(), way = new T.Vector3(), turn = new T.Matrix3().getNormalMatrix(this.move), flip = this.move.determinant() < 0;
    for (let i = 0; i < p.count; i++) {
      at.fromBufferAttribute(p, i); way.fromBufferAttribute(n, i); const c = typeof tint === 'function' ? tint(at, way) : tint;
      at.applyMatrix4(this.move); way.applyMatrix3(turn).normalize();
      this.position.push(at.x, at.y, at.z); this.normal.push(way.x, way.y, way.z); this.color.push(c.r, c.g, c.b); this.finish.push(FINISH_ID[finish]);
    }
    const count = g.index?.count ?? p.count, pick = (i: number): number => base + (g.index ? g.index.getX(i) : i);
    for (let i = 0; i < count; i += 3) this.index.push(pick(i), pick(i + (flip ? 2 : 1)), pick(i + (flip ? 1 : 2)));
    g.dispose();
    return this;
  }
  /** A block with properly rounded edges. `bend` may push any point about before it is placed. */
  block(at: V3, size: V3, round: number, tint: T.Color | ((at: T.Vector3) => T.Color), finish: Finish, { steps = 4, fill = 1, bend }: { steps?: number; fill?: number | V3; bend?: (p: T.Vector3) => unknown } = {}): this {
    steps = Clay.cut(steps, 1);
    const half = size.map(v => v / 2), r = Math.min(round, ...half) * .999, lines = half.map((h, axis) => { const parts = Clay.cut(typeof fill === 'number' ? fill : fill[axis]!, 2);
      const edge = Array.from({ length: steps + 1 }, (_, j) => h - r + r * Math.tan(Math.PI / 4 * j / steps)), flat = Array.from({ length: parts - 1 }, (_, j) => (h - r) * ((j + 1) * 2 / parts - 1));
      return [...edge.map(v => -v).reverse(), ...flat, ...edge];
    });
    for (let axis = 0; axis < 3; axis++) for (const face of [-1, 1]) {
      const a = (axis + 1) % 3, b = (axis + 2) % 3, la = lines[a]!, lb = lines[b]!, p: number[] = [], index: number[] = [], q = [0, 0, 0], n = [0, 0, 0], out = new T.Vector3();
      const normals: number[] = [];
      for (const y of lb) for (const x of la) {
        q[axis] = face * half[axis]!; q[a] = x; q[b] = y; let size2 = 0;
        for (let k = 0; k < 3; k++) { const inner = Math.max(-(half[k]! - r), Math.min(half[k]! - r, q[k]!)); n[k] = q[k]! - inner; size2 += n[k]! ** 2; q[k] = inner; }
        const l = Math.sqrt(size2) || 1; out.set(q[0]! + n[0]! / l * r + at[0], q[1]! + n[1]! / l * r + at[1], q[2]! + n[2]! / l * r + at[2]);
        bend?.(out); p.push(out.x, out.y, out.z); normals.push(n[0]! / l, n[1]! / l, n[2]! / l);
      }
      const w = la.length;
      for (let j = 0; j + 1 < lb.length; j++) for (let i = 0; i + 1 < w; i++) { const o = j * w + i; if (face > 0) index.push(o, o + 1, o + w, o + 1, o + w + 1, o + w); else index.push(o, o + w, o + 1, o + 1, o + w, o + w + 1); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3)); g.setIndex(index);
      if (bend) g.computeVertexNormals();
      this.patches.push({ start: this.index.length, base: this.position.length / 3, around: w - 1, down: lb.length - 1, sheet: true, flip: face < 0 !== this.move.determinant() < 0, edge: steps });
      this.mesh(g, tint, finish);
    }
    return this;
  }
  /** Turned on a lathe round the y axis. Points are [radius, height]; repeat a point to keep a crisp edge there. */
  turned(profile: readonly (readonly [number, number])[], tint: Tint, finish: Finish, sides = 40, smooth = 5): this {
    const runs: [number, number][][] = [[]];
    for (const point of profile) { const run = runs.at(-1)!, last = run.at(-1); if (last && last[0] === point[0] && last[1] === point[1]) runs.push([[...point]]); else run.push([...point]); }
    for (const run of runs) {
      if (run.length < 2) continue;
      const curve = run.length > 2 ? new T.CatmullRomCurve3(run.map(([r, y]) => new T.Vector3(r, y, 0)), false, 'centripetal') : undefined, down = curve ? (run.length - 1) * smooth : 1, at = new T.Vector3(), a = new T.Vector3(...run[0]!, 0), b = new T.Vector3(...run.at(-1)!, 0);
      this.surface(sides, down, (u, v, out) => { if (curve) curve.getPoint(v, at); else at.lerpVectors(a, b, v); const t = u * Math.PI * 2, r = Math.max(0, at.x); out.set(Math.cos(t) * r, at.y, Math.sin(t) * r); },
        (u, v, p) => typeof tint === 'function' ? tint(v, u * Math.PI * 2, p) : tint, finish);
    }
    return this;
  }
  /** A round cord, pipe or stick of even thickness. */
  cord(path: readonly V3[], radius: number, tint: Tint, finish: Finish, options: LoftOptions = {}): this { return this.loft(path, [radius, radius], [radius, radius], tint, finish, { rings: path.length * 7, sides: 12, side: [.31, .22, .93], caps: [.02, .02], ...options }); }
  geometry(): T.BufferGeometry {
    const g = new T.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['color', 3], ['finish', 1]] as const) g.setAttribute(name, new T.Float32BufferAttribute(this[name], size));
    g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(this.finish.length * 2), 2));
    g.setIndex(this.index); g.computeBoundingBox(); g.computeBoundingSphere(); remember(g, this.patches);
    return g;
  }
}
