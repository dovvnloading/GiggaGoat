import { downtownPublicSpaceAt, downtownPublicSpaces } from './downtown-public-space';
import { downtownFrontageData, downtownVergeData } from './downtown-verge';
import { frontagePlantClearance } from './frontage-layout';
import { buildingFootprints, foliageHitsBuilding } from './footprints';
import { collision } from './district-kit';
import { HOOFINGTON_FRONT_WALKS, HOOFINGTON_WALK_WIDTH } from './hoofington-entrances';
import { hoofingtonVergeData } from './hoofington-verge';
import { pavementAt, roadRibbonData } from './road-ribbons';
import { makeLocalStreets } from './roads';
import { terrainFaceHeight } from './terrain';
import type { IslandData, PropDescriptor, Vec2 } from './types';

export function isIslandTree(p: PropDescriptor): boolean {
  return p.kind === 'tree-oak' || p.kind === 'tree-pine' || p.kind === 'palm-tree';
}

/** Lateral section of the same offset polyline used by neighborhood paving. */
export function streetSection(points: readonly Vec2[], i: number, offset: number): Vec2 {
  const p = points[i]!, a = points[Math.max(0, i - 1)]!, b = points[Math.min(i + 1, points.length - 1)]!;
  const dx = b.x - a.x, dz = b.z - a.z;
  const length = Math.hypot(dx, dz) || 1;
  return { x: p.x + dz / length * offset, z: p.z - dx / length * offset };
}

/** Find paved ground at a trunk seat. The canopy may overhang the sidewalk. */
export function treePaving(island: IslandData) {
  const scale = island.size / 600;
  const asphalt = roadRibbonData(island, 'road');
  const surfaces = makeLocalStreets(island).flatMap(road => {
    if (road.from === 'hoofington') {
      const verge = hoofingtonVergeData(island, road, asphalt);
      return [{ id: road.id + ' sidewalk', positions: verge.positions, indices: verge.supportIndices }];
    }
    const { walk, kerb } = downtownVergeData(island, road, asphalt);
    return [
      ...[walk, kerb].map(surface => ({ id: road.id + ' sidewalk', positions: surface.positions, indices: surface.supportIndices })),
      { id: 'Downtown storefront paving', ...downtownFrontageData(island, road) },
    ];
  });
  function addStrip(id: string, points: readonly Vec2[], width: number): void {
    const positions: number[] = [], indices: number[] = [];
    for (let i = 0; i < points.length; i++) {
      for (const side of [-1, 1]) {
        const { x, z } = streetSection(points, i, side * width / 2);
        positions.push(x, terrainFaceHeight(island, x, z) + .07 * scale, z);
      }
      const a = i * 2 - 2;
      if (i) indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    surfaces.push({ id, positions, indices });
  }
  for (const street of island.streets ?? []) {
    addStrip(street.name + ' carriageway or sidewalk', street.points, street.width + 2 * street.sidewalk);
    for (const walk of street.walks) addStrip(street.name + ' address walk', [walk.from, walk.to], walk.width);
  }
  const farm = island.pois.find(p => p.id === 'hoofington')!.center;
  for (const walk of HOOFINGTON_FRONT_WALKS) {
    addStrip('Hoofington front walk', [
      { x: farm.x + walk.side * 3.4 * scale, z: farm.z + walk.entryZ * scale },
      ...walk.points.map(([x, z]) => ({ x: farm.x + walk.side * x * scale, z: farm.z + z * scale })),
    ], HOOFINGTON_WALK_WIDTH * scale);
  }
  const bounds = surfaces.map(surface => {
    let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity;
    for (let i = 0; i < surface.positions.length; i += 3) {
      west = Math.min(west, surface.positions[i]!);
      east = Math.max(east, surface.positions[i]!);
      north = Math.min(north, surface.positions[i + 2]!);
      south = Math.max(south, surface.positions[i + 2]!);
    }
    return { ...surface, west, east, north, south };
  });
  const spaces = downtownPublicSpaces(island);
  const frontage = frontagePlantClearance(island);
  return (x: number, z: number, foot: number, radius = 0): string | undefined => {
    if (downtownPublicSpaceAt(spaces, x, z, radius)) return 'Downtown public paving';
    if (frontage(x, z, radius)) return 'Shopfront court or entrance';
    for (const [dx, dz] of [[0, 0], [radius, 0], [-radius, 0], [0, radius], [0, -radius]] as const) {
      const u = x + dx, v = z + dz;
      for (const surface of bounds) {
        if (u < surface.west || u > surface.east || v < surface.north || v > surface.south) continue;
        const y = pavementAt(surface.positions, surface.indices, u, v);
        if (Math.abs(y - foot) < .8 * scale) return surface.id;
      }
      if (radius === 0) break;
    }
    return undefined;
  };
}

/** Keep decorative crowns clear of buildings and plant their trunks on soil. */
export function decorativeTreeSeat(island: IslandData) {
  const scale = island.size / 600;
  const obstacles = buildingFootprints(island.props);
  for (const road of [...island.roads, ...(island.damCarriageways ?? []), ...makeLocalStreets(island)]) {
    if (road.type !== 'road') continue;
    for (let i = 1; i < road.points.length; i++) {
      const a = road.points[i - 1]!, b = road.points[i]!;
      const dx = b.x - a.x, dz = b.z - a.z;
      obstacles.push({ x: (a.x + b.x) / 2, z: (a.z + b.z) / 2,
        sx: road.width, sz: Math.hypot(dx, dz), yaw: Math.atan2(dx, dz) });
    }
  }
  for (const p of island.props) {
    if (p.kind !== 'sign' && p.kind !== 'barrel' && p.kind !== 'trampoline') continue;
    obstacles.push({ ...p.transform.position, sx: p.size.x, sz: p.size.z, yaw: p.transform.rotationY });
  }
  for (const set of [...(island.districtSets ?? []), ...(island.streets ?? []).flatMap(s => s.courts)]) {
    for (const p of set.pieces) {
      const [w, , d] = collision[p.model].span;
      obstacles.push({ ...p.bottom, sx: w! * p.length, sz: d! * p.length, yaw: p.yaw });
    }
  }
  const onPaving = treePaving(island);
  return (origin: Vec2, sx: number, sz: number, yaw: number): Vec2 | undefined => {
    function suitable(x: number, z: number) {
      const ground = terrainFaceHeight(island, x, z);
      return ground > island.seaLevel + .35 * scale && !onPaving(x, z, ground, .5 * scale) &&
        !foliageHitsBuilding({ x, z, sx, sz, yaw }, obstacles, .2 * scale);
    }
    if (suitable(origin.x, origin.z)) return origin;
    for (let ring = 1; ring <= 8; ring++) {
      const distance = ring * 1.5 * scale;
      for (let i = 0; i < 24; i++) {
        const angle = i * Math.PI / 12 + ring * .19;
        const x = origin.x + distance * Math.cos(angle), z = origin.z + distance * Math.sin(angle);
        if (suitable(x, z)) return { x, z };
      }
    }
    return undefined;
  };
}
