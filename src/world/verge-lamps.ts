import { makeLocalStreets } from './roads';
import { roadsideGravelAt, roadsideStops } from './roadside-stops';
import { riverAt, segmentProjection, terrainSurfaceHeight } from './terrain';
import type { IslandData, PoiId, PropColliderDescriptor, Vec3 } from './types';

export type LampStyle = 'village' | 'market' | 'harbor' | 'works' | 'trail';
export interface VergeLamp {
  id: string;
  route: string;
  foot: Vec3;
  yaw: number;
  style: LampStyle;
  ornament: boolean;
  groundAim?: Vec3;
}

// The optical centre, post height and footing are shared by art, lighting and physics.
// Local +X points from the verge toward the road.
export const FIXTURES = {
  village: { lensX: 0.94, lensY: 3.47, top: 3.99, radius: 0.17 },
  market: { lensX: 1.22, lensY: 4.12, top: 4.69, radius: 0.18 },
  harbor: { lensX: 0.86, lensY: 3.34, top: 4.03, radius: 0.19 },
  works: { lensX: 1.3, lensY: 4.3, top: 4.78, radius: 0.17 },
  trail: { lensX: 0, lensY: 1.31, top: 1.61, radius: 0.16 },
} as const;

function districtStyle(district: PoiId): LampStyle {
  switch (district) {
    case 'hoofington':
      return 'village';
    case 'downtown-bleatsville':
      return 'market';
    case 'old-lighthouse':
    case 'baa-ardwalk':
      return 'harbor';
    case 'mt-gigga':
    case 'whispering-pines':
      return 'trail';
    default:
      return 'works';
  }
}

export function planVergeLamps(island: IslandData): VergeLamp[] {
  const scale = island.size / 600,
    streets = island.streets ?? [];
  const routes = [...streets, ...island.roads];
  const strips = [...routes, ...makeLocalStreets(island)].flatMap((r) =>
    r.points
      .slice(1)
      .map((b, i) => ({ a: r.points[i]!, b, width: r.width / 2 + ('sidewalk' in r ? r.sidewalk : 0) })),
  );
  const walks = [
    ...streets.flatMap((s) => s.walks),
    ...(island.districtSets ?? []).map((s) => ({ ...s.approach, width: 3 * scale })),
  ];
  const reserve = island.props
    .filter((p) => p.collidable || p.kind === 'bush')
    .map((p) => ({
      ...p.transform.position,
      c: Math.cos(p.transform.rotationY),
      s: Math.sin(p.transform.rotationY),
      w: p.size.x / 2,
      d: p.size.z / 2,
    }));
  for (const set of [...(island.districtSets ?? []), ...streets.flatMap((s) => s.courts)]) {
    for (const p of set.pieces)
      reserve.push({ ...p.bottom, w: p.length / 2, d: p.length / 2, c: Math.cos(p.yaw), s: Math.sin(p.yaw) });
  }
  const farm = island.pois.find((p) => p.id === 'hoofington')!.center;
  const dam = island.plots.find((p) => p.poiId === 'the-dam')!;
  const water = island.reservoir;
  const existing = island.props.filter((p) => p.kind === 'lamp').map((p) => p.transform.position);
  const lights: VergeLamp[] = [];
  const stops = roadsideStops(island);

  function open(p: Vec3, clearance: number): boolean {
    if (roadsideGravelAt(stops, p.x, p.z)) return false;
    if (
      existing.some((q) => Math.hypot(p.x - q.x, p.z - q.z) < clearance) ||
      lights.some((q) => Math.hypot(p.x - q.foot.x, p.z - q.foot.z) < clearance)
    )
      return false;
    if (
      p.y < island.seaLevel + 0.8 * scale ||
      Math.hypot(p.x - dam.center.x, p.z - dam.center.z) < dam.radius ||
      (Math.abs(p.x - farm.x) < 42 * scale && Math.abs(p.z - farm.z - 54 * scale) < 20 * scale)
    )
      return false;
    if (
      Math.hypot((p.x - water.center.x) / water.radiusX, (p.z - water.center.z) / water.radiusZ) < 1.04 &&
      p.y < water.level + scale
    )
      return false;
    const river = riverAt(p, island.river);
    if (river.distance < river.width / 2 + 0.7 * scale && p.y < river.level + 2 * scale) return false;
    if (
      strips.some(({ a, b, width }) => {
        const r = width + 0.38 * scale;
        return (
          p.x >= Math.min(a.x, b.x) - r &&
          p.x <= Math.max(a.x, b.x) + r &&
          p.z >= Math.min(a.z, b.z) - r &&
          p.z <= Math.max(a.z, b.z) + r &&
          segmentProjection(p, a, b).distance < r
        );
      })
    )
      return false;
    if (
      walks.some((w) => segmentProjection(p, w.from, w.to).distance < w.width / 2 + 0.72 * scale) ||
      [...island.spawns, ...island.relics].some(
        (s) => Math.hypot(s.position.x - p.x, s.position.z - p.z) < 3 * scale,
      )
    )
      return false;
    if (
      reserve.some((q) => {
        const dx = p.x - q.x,
          dz = p.z - q.z;
        return (
          Math.abs(dx * q.c - dz * q.s) < q.w + 1.15 * scale &&
          Math.abs(dx * q.s + dz * q.c) < q.d + 1.15 * scale
        );
      })
    )
      return false;
    return [
      [0.55, 0],
      [-0.55, 0],
      [0, 0.55],
      [0, -0.55],
    ].every(
      ([x, z]) =>
        Math.abs(p.y - terrainSurfaceHeight(island, p.x + x! * scale, p.z + z! * scale)) < 0.25 * scale,
    );
  }

  for (const route of routes) {
    const local = 'district' in route,
      trail = !local && route.type === 'trail';
    const pitch = scale * (local ? 22 : trail ? 34 : 28);
    let station = 0,
      next = pitch * 0.36,
      count = 0;
    for (let i = 1; i < route.points.length - 1; i++) {
      const a = route.points[i - 1]!,
        b = route.points[i]!,
        dx = b.x - a.x,
        dz = b.z - a.z;
      const span = Math.hypot(dx, dz);
      station += span;
      if (span < 0.001 || station < next || ('bridge' in b && b.bridge) || ('bridge' in a && a.bridge))
        continue;
      for (const side of count % 2 ? [-1, 1] : [1, -1]) {
        const edge = route.width / 2 + (local ? route.sidewalk + 0.8 * scale : (trail ? 1.0 : 1.65) * scale);
        const x = b.x + ((side * dz) / span) * edge,
          z = b.z - ((side * dx) / span) * edge;
        const foot = { x, z, y: terrainSurfaceHeight(island, x, z) };
        if ('y' in b && Math.abs(Number(b.y) - foot.y) > 1.55 * scale) continue;
        if (!open(foot, pitch * 0.64)) continue;
        const district = local
          ? route.district
          : island.pois.reduce((near, p) =>
              Math.hypot(p.center.x - x, p.center.z - z) < Math.hypot(near.center.x - x, near.center.z - z)
                ? p
                : near,
            ).id;
        lights.push({
          id: 'verge-lamp-' + route.id + '-' + count,
          route: route.id,
          foot,
          style: trail ? 'trail' : districtStyle(district),
          yaw: Math.atan2(-side * dx, -side * dz),
          ornament: count % 3 !== 1,
          groundAim: trail || route.id === 'crane-yard-gate-spur' ? {
            x: b.x, z: b.z, y: 'y' in b ? Number(b.y) : terrainSurfaceHeight(island, b.x, b.z),
          } : undefined,
        });
        next = station + pitch;
        count++;
        break;
      }
    }
  }
  // A book exchange or a posted works rota serves the whole street. Give it
  // one address among the regular lamps, away from the entrance where possible.
  for (const route of routes) {
    for (const style of ['village', 'works'] as const) {
      const candidates = lights.filter(l => l.route === route.id && l.style === style && l.ornament);
      const furnished = 'district' in route ? candidates[Math.floor(candidates.length / 2)] : undefined;
      for (const lamp of candidates) lamp.ornament = lamp === furnished;
    }
  }
  return lights;
}

export function vergeLampColliders(island: IslandData): PropColliderDescriptor[] {
  const scale = island.size / 600;
  return (island.vergeLamps ?? []).map((lamp) => {
    const spec = FIXTURES[lamp.style],
      height = spec.top * scale,
      diameter = 2 * spec.radius * scale;
    return {
      id: lamp.id,
      shape: 'cylinder',
      body: { type: 'static' },
      surface: lamp.style === 'trail' ? 'wood' : 'metal',
      size: { x: diameter, y: height, z: diameter },
      transform: { rotationY: lamp.yaw, position: { ...lamp.foot, y: lamp.foot.y + height / 2 } },
    };
  });
}
