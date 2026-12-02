import { roadRibbonData } from './road-ribbons';
import { makeLocalStreets } from './roads';
import { terrainSurfaceHeight } from './terrain';
import type { IslandData, Vec2 } from './types';

function clip(points: Vec2[], nx: number, nz: number, edge: number): Vec2[] {
  const kept: Vec2[] = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i]!, b = points[(i + 1) % points.length]!;
    const va = nx * a.x + nz * a.z - edge, vb = nx * b.x + nz * b.z - edge;
    if (va >= 0) kept.push(a);
    if (va * vb < 0) {
      const t = va / (va - vb);
      kept.push({ x: a.x + t * (b.x - a.x), z: a.z + t * (b.z - a.z) });
    }
  }
  return kept;
}

/** Intersect a convex footprint with the native triangles used by terrain and physics. */
export function visitTerrainFaces(island: IslandData, footprint: Vec2[],
  visit: (polygon: Vec2[], ix: number, iz: number, upper: boolean) => void): void {
  const cell = island.size / (island.resolution - 1), half = island.size / 2;
  const index = (v: number) => Math.max(0, Math.min(island.resolution - 2, Math.floor((v + half) / cell)));
  const left = index(Math.min(...footprint.map(p => p.x))), right = index(Math.max(...footprint.map(p => p.x)));
  const back = index(Math.min(...footprint.map(p => p.z))), front = index(Math.max(...footprint.map(p => p.z)));
  for (let ix = left; ix <= right; ix++) for (let iz = back; iz <= front; iz++) {
    const x = ix * cell - half, z = iz * cell - half;
    const square = clip(clip(clip(clip(footprint, 1, 0, x), -1, 0, -x - cell), 0, 1, z), 0, -1, -z - cell);
    for (const sign of [-1, 1]) {
      const polygon = clip(square, sign, sign, sign * (x + z + cell));
      if (polygon.length >= 3) visit(polygon, ix, iz, sign === 1);
    }
  }
}

/** Within an intersection both surfaces are planes, so their largest
 * separation is at a polygon vertex. Lower only the contributing terrain
 * samples, in proportion to their influence there. A cut cannot undo an
 * earlier clearance and the road grade and bridge decks stay in place. */
export function finishPavedBeds(island: IslandData): void {
  const { heights, size, resolution: n } = island;
  const cell = size / (n - 1), clearance = .075 * size / 600;
  const summit = island.pois.find(p => p.id === 'mt-gigga')!.center;
  for (const type of ['road', 'trail'] as const) {
    const { positions, supportIndices } = roadRibbonData(island, type);
    for (let i = 0; i < supportIndices.length; i += 3) {
      const vertex = (k: number) => {
        const at = supportIndices[i + k]! * 3;
        return { x: positions[at]!, y: positions[at + 1]!, z: positions[at + 2]! };
      };
      const a = vertex(0), b = vertex(1), c = vertex(2);
      if (type === 'trail' && [a, b, c].every(p => Math.hypot(p.x - summit.x, p.z - summit.z) > 25 * size / 600)) continue;
      const bx = b.x - a.x, bz = b.z - a.z, cx = c.x - a.x, cz = c.z - a.z;
      const det = bx * cz - bz * cx;
      if (Math.abs(det) < 1e-8) continue;
      const dx = ((b.y - a.y) * cz - (c.y - a.y) * bz) / det;
      const dz = ((c.y - a.y) * bx - (b.y - a.y) * cx) / det;
      visitTerrainFaces(island, [a, b, c], (polygon, ix, iz, upper) => {
        const base = iz * n + ix, ids = upper ? [base + n + 1, base + n, base + 1] : [base, base + 1, base + n];
        for (const p of polygon) {
          const u = (p.x + size / 2) / cell - ix, v = (p.z + size / 2) / cell - iz;
          const w = upper ? [u + v - 1, 1 - u, 1 - v] : [1 - u - v, u, v];
          const surface = a.y + dx * (p.x - a.x) + dz * (p.z - a.z);
          const excess = ids.reduce((sum, id, j) => sum + heights[id]! * w[j]!, clearance - surface);
          if (excess <= 0) continue;
          const divisor = w.reduce((sum, weight) => sum + weight * weight, 0);
          for (let j = 0; j < 3; j++) {
            const id = ids[j]!;
            heights[id] = heights[id]! - excess * Math.max(0, w[j]!) / divisor;
          }
        }
      });
    }
  }
}

/**
 * A hiking trail can cross a bank with its outer half on a graded ledge and
 * its inner half on natural ground. Physics already supports the higher of
 * those surfaces. Dress that exact intersection without cutting the hillside.
 */
export function surfaceTrailBanks(island: IslandData, ribbon: ReturnType<typeof roadRibbonData>): number[] {
  const { positions, indices, supportIndices } = ribbon;
  const across = ribbon.trailCuts?.across.slice() ?? Array.from({ length: positions.length / 3 }, (_, i): number => i % 2 ? 1 : -1);
  const lift = .035 * island.size / 600;
  const originalCount = supportIndices.length;
  for (let i = 0; i < originalCount; i += 3) {
    const vertex = (k: number) => {
      const index = supportIndices[i + k]!;
      return { x: positions[index * 3]!, y: positions[index * 3 + 1]!, z: positions[index * 3 + 2]!, across: across[index]! };
    };
    const a = vertex(0), b = vertex(1), c = vertex(2);
    const bx = b.x - a.x, bz = b.z - a.z, cx = c.x - a.x, cz = c.z - a.z;
    const det = bx * cz - bz * cx;
    if (Math.abs(det) < 1e-8) continue;
    visitTerrainFaces(island, [a, b, c], polygon => {
      const seats = polygon.map(({ x, z }) => {
        const u = ((x - a.x) * cz - (z - a.z) * cx) / det;
        const v = (bx * (z - a.z) - bz * (x - a.x)) / det;
        const y = terrainSurfaceHeight(island, x, z) + lift;
        return { x, y, z, margin: y - (a.y + u * (b.y - a.y) + v * (c.y - a.y)),
          side: a.across + u * (b.across - a.across) + v * (c.across - a.across) };
      });
      const first = positions.length / 3;
      for (const [j, p] of seats.entries()) {
        const q = seats[(j + 1) % seats.length]!;
        if (p.margin >= 0) { positions.push(p.x, p.y, p.z); across.push(p.side); }
        if (p.margin * q.margin < 0) {
          const t = p.margin / (p.margin - q.margin);
          positions.push(p.x + t * (q.x - p.x), p.y + t * (q.y - p.y), p.z + t * (q.z - p.z));
          across.push(p.side + t * (q.side - p.side));
        }
      }
      for (let j = first + 2; j < positions.length / 3; j++) {
        indices.push(first, j - 1, j);
        supportIndices.push(first, j - 1, j);
      }
    });
  }
  return across;
}

/** Mark native cells touched by a travelled route, including driveways.
 * Distant terrain keeps its native diagonals in these corridors. */
export function routeDetailCells(island: IslandData): Uint8Array {
  const n = island.resolution, mask = new Uint8Array(n * n);
  const cell = island.size / (n - 1);
  const stamp = (points: readonly Vec2[], margin: number) => {
    const index = (v: number) => Math.max(0, Math.min(n - 2, Math.floor((v + island.size / 2) / cell)));
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1]!, b = points[i]!;
      const left = index(Math.min(a.x, b.x) - margin), right = index(Math.max(a.x, b.x) + margin);
      for (let z = index(Math.min(a.z, b.z) - margin); z <= index(Math.max(a.z, b.z) + margin); z++) {
        mask.fill(1, z * n + left, z * n + right + 1);
      }
    }
  };
  for (const road of [...island.roads, ...makeLocalStreets(island)]) stamp(road.points, road.width + cell);
  for (const street of island.streets ?? []) {
    stamp(street.points, street.width / 2 + street.sidewalk + cell);
    for (const walk of street.walks) stamp([walk.from, walk.to], walk.width / 2 + cell);
  }
  return mask;
}
