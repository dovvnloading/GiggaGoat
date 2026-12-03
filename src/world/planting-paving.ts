import { CRANE_YARD_PLAN } from './crane-yard';
import { downtownFrontageData } from './downtown-verge';
import { hoofingtonFrontWalkPaths } from './hoofington-entrances';
import { makeLocalStreets } from './roads';
import { segmentProjection } from './terrain';
import type { IslandData, Vec2 } from './types';

function pavedPatch(points: readonly Vec2[]) {
  const west = Math.min(...points.map(p => p.x)), east = Math.max(...points.map(p => p.x));
  const north = Math.min(...points.map(p => p.z)), south = Math.max(...points.map(p => p.z));
  return (point: Vec2, radius: number): boolean => {
    if (point.x + radius < west || point.x - radius > east ||
        point.z + radius < north || point.z - radius > south) return false;
    let positive = false, negative = false;
    for (const [i, a] of points.entries()) {
      const b = points[(i + 1) % points.length]!;
      const side = (b.x - a.x) * (point.z - a.z) - (b.z - a.z) * (point.x - a.x);
      positive ||= side > 1e-6;
      negative ||= side < -1e-6;
      if (radius > 0 && segmentProjection(point, a, b).distance < radius) return true;
    }
    return !positive || !negative;
  };
}

/** Test a ground planting's footprint against the same edges the visible slabs use. */
export function plantingPaving(island: IslandData) {
  const streets = makeLocalStreets(island);
  const village = streets.find(street => street.from === 'hoofington')!;
  const city = streets.find(street => street.from === 'downtown-bleatsville')!;
  const patches = hoofingtonFrontWalkPaths(island, village).flatMap(({ points, halfWidth }) =>
    points.slice(1).map((b, i) => {
      const a = points[i]!;
      return pavedPatch([
        { x: a.x, z: a.z - halfWidth }, { x: b.x, z: b.z - halfWidth },
        { x: b.x, z: b.z + halfWidth }, { x: a.x, z: a.z + halfWidth },
      ]);
    }));
  const { positions, indices } = downtownFrontageData(island, city);
  const vertex = (i: number) => ({ x: positions[3 * i]!, z: positions[3 * i + 2]! });
  for (let i = 0; i < indices.length; i += 3) {
    patches.push(pavedPatch([vertex(indices[i]!), vertex(indices[i + 1]!), vertex(indices[i + 2]!)]));
  }
  const yard = island.pois.find(p => p.id === 'crane-yard')!.center;
  const scale = island.size / 600;
  const width = CRANE_YARD_PLAN.halfWidth * scale, depth = CRANE_YARD_PLAN.halfDepth * scale;
  patches.push(pavedPatch([
    { x: yard.x - width, z: yard.z - depth }, { x: yard.x + width, z: yard.z - depth },
    { x: yard.x + width, z: yard.z + depth }, { x: yard.x - width, z: yard.z + depth },
  ]));
  return (point: Vec2, radius = 0): boolean => patches.some(patch => patch(point, radius));
}
