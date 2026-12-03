import { point, routeBoundary, type RouteCorner as Corner } from './route-boundary';
type Surface = { positions: number[]; indices: number[]; supportIndices: number[] };
export interface TrailCuts {
  across: number[];
  banks: [number, number][];
}

/** Clip gravel tops and banks together, retaining UVs and the walkable faces. */
export function fitTrailJunctions(trail: Surface, road: Surface, skirts: number[], scale: number,
  adjoining: Pick<Surface, 'positions' | 'supportIndices'>[] = []): TrailCuts {
  const { cut, grade: approach } = routeBoundary([road, ...adjoining], scale);
  const across: number[] = Array.from({ length: trail.positions.length / 3 }, (_, i) => (i % 2 ? 1 : -1));
  const banks: [number, number][] = [],
    depths = new Map<number, number>();
  for (const [i, k] of skirts.entries()) {
    const depth = i % 4 < 2 ? 0 : trail.positions[skirts[i - 2]! * 3 + 1]! - trail.positions[k * 3 + 1]!;
    depths.set(k, depth);
    banks.push([k, depth / scale]);
  }
  const original = trail.positions.slice();
  for (let k = 0; k < across.length; k++) {
    const p = point(original, k);
    trail.positions[k * 3 + 1] = approach(p, depths.get(k) ?? 0);
  }
  const corner = (i: number): Corner => ({
    ...point(original, i),
    across: across[i]!,
    depth: depths.get(i) ?? 0,
    index: i,
  });
  function vertex(p: Corner, bank: boolean) {
    if (p.index >= 0) return p.index;
    p.index = trail.positions.length / 3;
    trail.positions.push(p.x, approach(p, p.depth), p.z);
    across.push(p.across);
    if (bank) banks.push([p.index, p.depth / scale]);
    return p.index;
  }
  const shared = new Map<string, number[]>();
  function cutFaces(indices: number[], physical: boolean) {
    const out: number[] = [];
    for (let i = 0; i < indices.length; i += 3) {
      const a = indices[i]!,
        b = indices[i + 1]!,
        c = indices[i + 2]!,
        key = a + ',' + b + ',' + c;
      const cached = physical ? shared.get(key) : undefined;
      if (cached) {
        out.push(...cached);
        continue;
      }
      const poly = [corner(a), corner(b), corner(c)];
      const pieces = cut(poly);
      if (pieces.length === 1 && pieces[0] === poly) {
        out.push(a, b, c);
        continue;
      }
      const tris: number[] = [],
        bank = depths.has(a);
      for (const piece of pieces) {
        const pts = piece.map((p) => vertex(p, bank));
        for (let j = 2; j < pts.length; j++) tris.push(pts[0]!, pts[j - 1]!, pts[j]!);
      }
      if (!physical) shared.set(key, tris);
      out.push(...tris);
    }
    return out;
  }
  trail.indices = cutFaces(trail.indices, false);
  trail.supportIndices = cutFaces(trail.supportIndices, true);
  return { across, banks };
}
