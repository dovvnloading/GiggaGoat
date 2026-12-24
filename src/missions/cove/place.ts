import { segmentProjection, terrainSurfaceHeight } from '../../world/terrain';
import type { IslandData, Vec2, Vec3 } from '../../world/types';

/** A stretch of empty beach: a coconut tree on the sand and something very large asleep in the shallows. */
export interface CoveSite {
  tree: Vec3;
  /** Where King Clawd stands to talk, at the water's edge. */
  stand: Vec3;
  /** Where he sleeps, out in deeper water. */
  bed: Vec3;
  /** Compass heading from the tree out to sea. */
  heading: number;
  scale: number;
}

/** He comes up this far to the left of the tree, so the trunk never hides him from whoever headbutted it. */
const ASIDE = 4.4;
const SMALL = new Set(['grass-tuft', 'flower', 'mushroom']);

/** Reads the finished island for a level bit of sand with open sea just past it. Never moves anything. */
export function placeCove(island: IslandData): CoveSite | undefined {
  const k = island.size / 600, sea = island.seaLevel, floor = (x: number, z: number) => terrainSurfaceHeight(island, x, z);
  const pier = island.pois.find(p => p.id === 'baa-ardwalk')?.center;
  if (!pier) return;
  const near = (at: Vec2, reach: number): boolean => Math.hypot(at.x - pier.x, at.z - pier.z) < reach * k;
  const solids = [
    ...island.props.filter(p => !SMALL.has(p.kind)).map(p => ({ at: p.transform.position, r: Math.hypot(p.size.x, p.size.z) * .45 })),
    ...island.colliders.filter(p => p.shape !== 'heightfield').map(p => ({ at: p.transform.position, r: Math.hypot(p.size.x, p.size.z) * .45 })),
    ...island.spawns.map(p => ({ at: p.position, r: 5 * k })), ...island.relics.map(p => ({ at: p.position, r: 3 * k })),
    // Pinball Bandit and Quacktopus are already parked along this beach.
    ...[[-19, -21], [30, 22]].map(([x, z]) => ({ at: { x: pier.x + x! * k, z: pier.z + z! * k }, r: 8 * k })),
  ].filter(p => near(p.at, 260));
  const roads = [...island.roads, ...(island.localStreets ?? [])].flatMap(road => road.points.slice(1).map((b, i) =>
    ({ a: road.points[i]!, b, half: road.width / 2 }))).filter(s => near(s.a, 260) || near(s.b, 260));
  const clear = (at: Vec2, room: number): boolean => solids.every(p => Math.hypot(p.at.x - at.x, p.at.z - at.z) > p.r + room * k) &&
    roads.every(s => segmentProjection(at, s.a, s.b).distance > s.half + room * k);
  let best: CoveSite | undefined, bestScore = Infinity;
  for (let ring = 24; ring <= 210; ring += 6) for (let i = 0, n = Math.ceil(ring / 3); i < n; i++) {
    const a = i / n * Math.PI * 2, x = pier.x + Math.cos(a) * ring * k, z = pier.z + Math.sin(a) * ring * k;
    const y = floor(x, z), dry = (y - sea) / k;
    if (dry < .7 || dry > 3.4 || !clear({ x, z }, 2.4)) continue;
    for (let turn = 0; turn < 16; turn++) {
      const heading = turn * Math.PI / 8, dx = Math.sin(heading), dz = -Math.cos(heading);
      const at = (d: number): Vec3 => { const px = x + (dx * d + dz * ASIDE) * k, pz = z + (dz * d - dx * ASIDE) * k; return { x: px, y: floor(px, pz), z: pz }; };
      // Walk out from beside the tree to the first wet sand, then make sure it keeps getting deeper.
      let edge = 0;
      for (let d = 5; d <= 15 && !edge; d += .5) if (at(d).y < sea + .12 * k) edge = d;
      if (!edge) continue;
      const stand = at(edge), bed = at(edge + 9);
      if (bed.y > sea - 1.7 * k || !clear(stand, 3) || !clear(bed, 3.2) || !clear(at(edge / 2), 1.8)) continue;
      const slope = Math.abs(floor(x + dx * 3 * k, z + dz * 3 * k) - y) + Math.abs(floor(x + dz * 3 * k, z - dx * 3 * k) - floor(x - dz * 3 * k, z + dx * 3 * k));
      const score = ring * .12 + Math.abs(edge - 8) + slope / k * 3;
      if (score < bestScore) {
        bestScore = score;
        best = { tree: { x, y, z }, stand: { ...stand, y: Math.max(stand.y, sea - .25 * k) }, bed, heading, scale: k };
      }
    }
  }
  return best;
}
