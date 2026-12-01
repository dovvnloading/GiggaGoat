import type { Vec2, Vec3 } from './types';

export interface RouteCorner extends Vec3 {
  across: number;
  depth: number;
  index: number;
}
type Corner = RouteCorner;
type Surface = { positions: number[]; supportIndices: number[] };
interface Face {
  corners: Vec3[];
  orientation: number;
  area: number;
  yMin: number;
  yMax: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}
export const point = (pos: number[], i: number): Vec3 => ({
  x: pos[i * 3]!,
  y: pos[i * 3 + 1]!,
  z: pos[i * 3 + 2]!,
});

/** Index the higher-priority surfaces once. Preserve elevated bridges and fit
 * intersecting pavements to the exposed edge of the actual triangle mesh. */
export function routeBoundary(roads: Surface[], scale: number) {
  const cell = 12 * scale,
    reach = 2.5 * scale,
    gradeLimit = 1.45 * scale,
    epsilon = 1e-7 * scale;
  const bins = new Map<number, Map<number, Face[]>>();

  const side = (a: Vec2, b: Vec2, p: Vec2) => (b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x);
  for (const road of roads)
    for (let i = 0; i < road.supportIndices.length; i += 3) {
      const corners = road.supportIndices.slice(i, i + 3).map((k) => point(road.positions, k));
      const [a, b, c] = corners as [Vec3, Vec3, Vec3],
        area = side(a, b, c);
      if (Math.abs(area) < epsilon * epsilon) continue;
      const face = {
        corners,
        area,
        minX: Math.min(a.x, b.x, c.x),
        maxX: Math.max(a.x, b.x, c.x),
        minZ: Math.min(a.z, b.z, c.z),
        maxZ: Math.max(a.z, b.z, c.z),
        orientation: Math.sign(area),
        yMin: Math.min(a.y, b.y, c.y),
        yMax: Math.max(a.y, b.y, c.y),
      };
      for (
        let x = Math.floor((Math.min(a.x, b.x, c.x) - reach) / cell);
        x <= Math.floor((Math.max(a.x, b.x, c.x) + reach) / cell);
        x++
      ) {
        let row = bins.get(x);
        if (!row) {
          row = new Map();
          bins.set(x, row);
        }
        for (
          let z = Math.floor((Math.min(a.z, b.z, c.z) - reach) / cell);
          z <= Math.floor((Math.max(a.z, b.z, c.z) + reach) / cell);
          z++
        ) {
          const list = row.get(z);
          if (list) list.push(face);
          else row.set(z, [face]);
        }
      }
    }
  const nearby = (p: Vec2) => bins.get(Math.floor(p.x / cell))?.get(Math.floor(p.z / cell)) ?? [];
  function approach(p: Vec3, depth: number) {
    let best = reach * reach,
      grade = p.y;
    for (const f of nearby(p)) {
      if (p.y + depth < f.yMin - gradeLimit || p.y + depth > f.yMax + gradeLimit) continue;
      const [a, b, c] = f.corners as [Vec3, Vec3, Vec3];
      const u = side(b, c, p) / f.area,
        v = side(c, a, p) / f.area,
        w = 1 - u - v;
      if (Math.min(u, v, w) >= -1e-7) return a.y * u + b.y * v + c.y * w - depth;
      for (let e = 0; e < 3; e++) {
        const a = f.corners[e]!,
          b = f.corners[(e + 1) % 3]!,
          dx = b.x - a.x,
          dz = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
        const dist = (p.x - a.x - t * dx) ** 2 + (p.z - a.z - t * dz) ** 2;
        if (dist >= best) continue;
        best = dist;
        grade = a.y + (b.y - a.y) * t - depth;
      }
    }
    const t = 1 - Math.sqrt(best) / reach;
    return p.y + (grade - p.y) * t * t * (3 - 2 * t);
  }
  function subtract(poly: Corner[], face: Face): Corner[][] {
    const winding = Math.sign(
      poly.slice(1, -1).reduce((area, p, i) => area + side(poly[0]!, p, poly[i + 2]!), 0)
    );
    if (
      winding &&
      poly.some((p, i) =>
        face.corners.every((q) => winding * side(p, poly[(i + 1) % poly.length]!, q) <= epsilon)
      )
    )
      return [poly];
    const distances = face.corners.map((a, i) =>
      poly.map((p) => face.orientation * side(a, face.corners[(i + 1) % 3]!, p))
    );
    if (distances.some((row) => row.every((d) => d <= epsilon))) return [poly];
    const outside: Corner[][] = [];
    let rest = poly;
    for (let i = 0; i < 3 && rest.length; i++) {
      const a = face.corners[i]!,
        b = face.corners[(i + 1) % 3]!,
        inside: Corner[] = [],
        cut: Corner[] = [];
      for (let j = 0; j < rest.length; j++) {
        const p = rest[j]!,
          q = rest[(j + 1) % rest.length]!;
        const dp = face.orientation * side(a, b, p),
          dq = face.orientation * side(a, b, q);
        if (dp >= -epsilon) inside.push(p);
        if (dp <= epsilon) cut.push(p);
        if ((dp > epsilon && dq < -epsilon) || (dp < -epsilon && dq > epsilon)) {
          const t = dp / (dp - dq),
            r = {
              x: p.x + t * (q.x - p.x),
              z: p.z + t * (q.z - p.z),
              y: p.y + t * (q.y - p.y),
              depth: p.depth + t * (q.depth - p.depth),
              across: p.across + t * (q.across - p.across),
              index: -1,
            };
          inside.push(r);
          cut.push(r);
        }
      }
      if (cut.length >= 3) outside.push(cut);
      rest = inside;
    }
    return outside;
  }
  function cut(poly: Corner[]): Corner[][] {
    if (poly.every((p) => !nearby(p).length)) {
      // Large triangles can span multiple bins with all their corners outside.
      const a = poly[0]!;
      if (
        poly.every(
          (p) =>
            Math.floor(p.x / cell) === Math.floor(a.x / cell) &&
            Math.floor(p.z / cell) === Math.floor(a.z / cell)
        )
      )
        return [poly];
    }
    const xs = poly.map((p) => p.x),
      zs = poly.map((p) => p.z),
      ys = poly.map((p) => p.y + p.depth);
    const minX = Math.min(...xs),
      maxX = Math.max(...xs),
      minZ = Math.min(...zs),
      maxZ = Math.max(...zs);
    const low = Math.min(...ys) - gradeLimit,
      high = Math.max(...ys) + gradeLimit;
    const candidates = new Set<Face>();
    for (let x = Math.floor(Math.min(...xs) / cell); x <= Math.floor(Math.max(...xs) / cell); x++)
      for (let z = Math.floor(Math.min(...zs) / cell); z <= Math.floor(Math.max(...zs) / cell); z++)
        for (const f of bins.get(x)?.get(z) ?? []) candidates.add(f);
    let pieces = [poly];
    for (const f of candidates) {
      if (high < f.yMin || low > f.yMax || maxX < f.minX || minX > f.maxX || maxZ < f.minZ || minZ > f.maxZ)
        continue;
      pieces = pieces.flatMap((p) => subtract(p, f));
      if (!pieces.length) break;
    }
    return pieces;
  }
  return { cut, grade: approach };
}
