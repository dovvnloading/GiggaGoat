import * as T from 'three';
import { Clay, type Tint, type V3 } from '../Clay';
import type { Finish } from '../finish';

export type Wearer = 'goat' | 'roman';
const { sin, cos, PI, max, min, sqrt, abs } = Math;
export const ink = (hex: number): T.Color => new T.Color(hex);
export const mixed = (a: T.Color, b: T.Color, t: number): T.Color => a.clone().lerp(b, min(1, max(0, t)));

type Shape = (u: number, v: number, out: T.Vector3) => unknown;
/** Which way a sheet faces at one spot, read from the spots around it. */
function facing(shape: Shape, u: number, v: number, n: T.Vector3): T.Vector3 {
  const e = .004, a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), d = new T.Vector3();
  shape(u + e, v, a); shape(u - e, v, b); shape(u, min(1, v + e), c); shape(u, max(0, v - e), d);
  return n.crossVectors(a.sub(b), c.sub(d)).normalize();
}
export interface SheetOptions { /** The u edges meet, as on a hat brim. */ ring?: boolean; /** Rounds the edge over this share of the width. */ soft?: number }
/** Cloth, petals, felt: one closed skin with a front, a back and a rounded edge. `tint` gets side 0 for the front and 1 for the back. */
export function sheet(c: Clay, across: number, down: number, shape: Shape, thick: number | ((u: number, v: number) => number), tint: (u: number, v: number, side: 0 | 1) => T.Color, finish: Finish | ((u: number, v: number, side: 0 | 1) => Finish), { ring = false, soft = .06 }: SheetOptions = {}): void {
  const n = new T.Vector3(), deep = (u: number, v: number): number => (typeof thick === 'number' ? thick : thick(u, v)) / 2;
  const round = (gap: number): number => gap >= soft ? 1 : sqrt(max(0, 1 - (1 - gap / soft) ** 2));
  const point = (u: number, v: number, back: boolean, edge: number, out: T.Vector3): void => { shape(u, v, out); facing(shape, u, v, n); out.addScaledVector(n, (back ? -1 : 1) * deep(u, v) * edge); };
  const made = typeof finish === 'string' ? finish : undefined;
  if (ring) c.surface(across, down * 2, (u, w, out) => { const back = w > .5, v = back ? (1 - w) * 2 : w * 2; point(u, v, back, round(1 - v), out); },
    (u, w) => tint(u, w > .5 ? (1 - w) * 2 : w * 2, w > .5 ? 1 : 0), made ?? ((u, w) => (finish as (u: number, v: number, side: 0 | 1) => Finish)(u, w > .5 ? (1 - w) * 2 : w * 2, w > .5 ? 1 : 0)));
  else c.surface(across * 2, down, (w, v, out) => { const back = w > .5, u = back ? (1 - w) * 2 : w * 2; point(u, v, back, round(min(u, 1 - u)) * round(min(v, 1 - v)), out); },
    (w, v) => tint(w > .5 ? (1 - w) * 2 : w * 2, v, w > .5 ? 1 : 0), made ?? ((w, v) => (finish as (u: number, v: number, side: 0 | 1) => Finish)(w > .5 ? (1 - w) * 2 : w * 2, v, w > .5 ? 1 : 0)));
}
/** Rope laid up from three strands. */
export function rope(c: Clay, path: readonly V3[], radius: number, tint: Tint, finish: Finish, twists: number, closed = false): void {
  const rings = Math.round(twists * 7);
  c.loft(path, [radius, radius], [radius, radius], tint, finish, { rings, sides: 12, side: [.31, .22, .93], caps: closed ? [0, 0] : [.004, .004], bump: (t, a) => .86 + .2 * abs(cos(1.5 * a + t * twists * PI)) });
}
/** A radius read from a table of evenly spaced angles, starting at the front (−z) and turning towards +x. */
export function around(table: readonly number[], a: number): number {
  const x = ((a / (PI * 2)) % 1 + 1) % 1 * table.length, i = Math.floor(x), t = x - i, n = table.length, p = (k: number): number => table[(i + k + n) % n]!;
  return p(0) + .5 * t * (p(1) - p(-1) + t * (2 * p(-1) - 5 * p(0) + 4 * p(1) - p(2) + t * (3 * (p(0) - p(1)) + p(2) - p(-1))));
}
export function part(name: string, clay: Clay, material: T.Material, at: V3 = [0, 0, 0], shadow = true): T.Mesh {
  const mesh = new T.Mesh(clay.geometry(), material); mesh.name = name; mesh.position.set(...at); mesh.castShadow = mesh.receiveShadow = shadow; return mesh;
}
export type Bend = (p: T.Vector3) => V3;
/** Poses the piece can be blended towards. Each bend says how far a point moves; the shading follows it. Clones keep their own blend. */
export function poses(mesh: T.Mesh, bends: Record<string, Bend>): T.Mesh {
  const g = mesh.geometry as T.BufferGeometry, at = g.getAttribute('position'), way = g.getAttribute('normal'), p = new T.Vector3(), q = new T.Vector3(), n = new T.Vector3(), m = new T.Matrix3(), e = .003;
  g.morphAttributes.position = []; g.morphAttributes.normal = []; g.morphTargetsRelative = true;
  for (const [name, bend] of Object.entries(bends)) {
    const move = new Float32Array(at.count * 3), turn = new Float32Array(at.count * 3);
    for (let i = 0; i < at.count; i++) {
      p.fromBufferAttribute(at, i); n.fromBufferAttribute(way, i); const d = bend(p); move.set(d, i * 3);
      const [x, y, z] = ([[e, 0, 0], [0, e, 0], [0, 0, e]] as const).map(s => bend(q.set(p.x + s[0], p.y + s[1], p.z + s[2])).map((v, k) => (v - d[k]!) / e)) as unknown as [V3, V3, V3];
      m.set(1 + x[0], y[0], z[0], x[1], 1 + y[1], z[1], x[2], y[2], 1 + z[2]);
      if (abs(m.determinant()) > .02) q.copy(n).applyMatrix3(m.invert().transpose()).normalize().sub(n); else q.set(0, 0, 0);
      q.toArray(turn, i * 3);
    }
    const a = new T.BufferAttribute(move, 3), b = new T.BufferAttribute(turn, 3); a.name = b.name = name;
    g.morphAttributes.position.push(a); g.morphAttributes.normal.push(b);
  }
  mesh.updateMorphTargets(); g.computeBoundingBox(); g.computeBoundingSphere();
  return mesh;
}
export const wave = (x: number): number => sin(x * PI * 2);
