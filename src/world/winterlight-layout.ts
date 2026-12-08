import { WINTERLIGHT_ITEMS, WINTERLIGHT_STATIONS, type WinterlightItem, type WinterlightStation } from '../gameplay/winterlight';
import { biomeAt, riverAt, segmentProjection, terrainFaceHeight } from './terrain';
import { getDamOutflow, isDamHeadwater } from './dam-landscape';
import { gigBoardPosition } from './gig-board-sites';
import { hashString } from './random';
import type { IslandData, Transform, Vec2, Vec3 } from './types';

export interface WinterlightItemSite extends WinterlightItem { position: Vec3; yaw: number }
export interface WinterlightStationSite extends WinterlightStation { position: Vec3; yaw: number; radius: number }
export interface WinterlightLayout { items: WinterlightItemSite[]; stations: WinterlightStationSite[] }

/** Shared sculpture proportions keep climbable collision and painted art aligned. */
export const WINTERLIGHT_SNOWGOAT_BALLS = [
  { y: 2, radius: 2.45, scaleY: .86 }, { y: 4.7, radius: 1.75, scaleY: .95 }, { y: 6.9, radius: 1.25, scaleY: 1 },
] as const;
export const WINTERLIGHT_TREE_TRUNK = { radius: .52, height: 2.5 } as const;

export function distanceFromBox(point: Vec2, transform: Transform, size: Vec3): number {
  const dx = point.x - transform.position.x, dz = point.z - transform.position.z;
  const c = Math.cos(transform.rotationY), s = Math.sin(transform.rotationY);
  return Math.hypot(Math.max(0, Math.abs(c * dx - s * dz) - size.x / 2),
    Math.max(0, Math.abs(s * dx + c * dz) - size.z / 2));
}

/** Keep seasonal attractions on real, dry ground and outside existing gameplay lanes.
 * Radius is in world metres, and covers the entire sculpture, not just its centre. */
export function winterlightGround(island: IslandData, point: Vec2, radius = island.size / 600): number | undefined {
  const scale = island.size / 600, { x, z } = point;
  if (!Number.isFinite(x) || !Number.isFinite(z) ||
    Math.max(Math.abs(x), Math.abs(z)) + radius > island.size / 2 - scale) return;
  const y = terrainFaceHeight(island, x, z);
  const outflow = island.pois.some(p => p.id === 'the-dam') ? getDamOutflow(island) : undefined;
  for (let i = 0; i <= 8; i++) {
    const r = i === 8 ? 0 : radius, a = i * Math.PI / 4;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    const h = terrainFaceHeight(island, px, pz), river = riverAt({ x: px, z: pz }, island.river);
    if (h < island.seaLevel + .8 * scale || Math.abs(h - y) > Math.max(.35 * scale, radius * .2) ||
      ['ocean', 'freshwater', 'cliff'].includes(biomeAt(island, px, pz)) ||
      (river.distance < river.width / 2 && h < river.level + .35 * scale) ||
      (outflow && (isDamHeadwater(island, px, pz) ||
        (outflow.containsXZ(px, pz) && h < outflow.surfaceY(pz) + .3 * scale)))) return;
  }
  const routes = [...island.roads, ...(island.localStreets ?? []), ...(island.streets ?? [])];
  for (const road of routes) for (let i = 1; i < road.points.length; i++) {
    if (segmentProjection(point, road.points[i - 1]!, road.points[i]!).distance < road.width / 2 + radius + .55 * scale) return;
  }
  const blocked = (transform: Transform, size: Vec3): boolean => {
    if (transform.position.y + size.y / 2 < y + .08 * scale ||
      transform.position.y - size.y / 2 > y + Math.max(3 * scale, radius * 2.5)) return false;
    const extent = Math.hypot(size.x, size.z) / 2 + radius + .3 * scale;
    if (Math.abs(transform.position.x - x) > extent || Math.abs(transform.position.z - z) > extent) return false;
    return distanceFromBox(point, transform, size) < radius + .3 * scale;
  };
  if (island.props.some(p => !['grass-tuft', 'flower', 'mushroom', 'fern'].includes(p.kind) && blocked(p.transform, p.size))) return;
  if (island.colliders.some(p => p.shape !== 'heightfield' && blocked(p.transform, p.size))) return;
  for (const street of island.streets ?? []) for (const walk of street.walks) {
    if (segmentProjection(point, walk.from, walk.to).distance < walk.width / 2 + radius + .3 * scale) return;
  }
  return y;
}

const preferred: Readonly<Record<string, readonly [number, number]>> = {
  snowman: [9, 27], 'winterlight-tree': [-13, -58],
  'hoofington-lights': [-10, -23], 'hoofington-gifts': [10, -7],
  'downtown-lights': [8, -35], 'downtown-gifts': [10, 32],
  'boardwalk-lights': [-12, -19], 'boardwalk-gifts': [12, -18],
};

/** Stable IDs are independent of scenery RNG. One shared layout drives guidance,
 * interaction, collision and art, so a glowing parcel is always the actual pickup. */
export function placeWinterlightSites(island: IslandData, excluded: readonly Vec2[] = []): WinterlightLayout {
  const scale = island.size / 600, result: WinterlightLayout = { items: [], stations: [] };
  const reserved: Array<Vec2 & { radius: number }> = [
    ...excluded.map(p => ({ ...p, radius: 4.5 * scale })),
    ...island.spawns.map(p => ({ ...p.position, radius: 3 * scale })),
    ...island.relics.map(p => ({ ...p.position, radius: 2.2 * scale })),
    ...(island.townSites ?? []).map(p => ({ ...p, radius: 3.2 * scale })),
    ...island.pois.map(p => ({ ...gigBoardPosition(island, p), radius: 4.5 * scale })),
  ];
  const stationOrder = [...WINTERLIGHT_STATIONS].sort((a, b) =>
    Number(b.kind === 'snowman' || b.kind === 'finale') - Number(a.kind === 'snowman' || a.kind === 'finale'));
  for (const definition of [...stationOrder, ...WINTERLIGHT_ITEMS]) {
    const poi = island.pois.find(p => p.id === definition.district);
    if (!poi) continue;
    const station = definition.kind === 'snowman' || definition.kind === 'decorations' ||
      definition.kind === 'delivery' || definition.kind === 'finale';
    const radius = (definition.kind === 'snowman' ? 3.2 : definition.kind === 'finale' ? 3.8 : station ? 1.6 : .85) * scale;
    const seed = hashString(definition.id + ':winterlight'), phase = seed / 4294967296 * Math.PI * 2;
    const [ox, oz] = preferred[definition.id] ?? [Math.cos(phase) * 24, Math.sin(phase) * 24];
    const target = { x: poi.center.x + ox * scale, z: poi.center.z + oz * scale };
    const candidates: Array<Vec2 & { score: number }> = [];
    const limit = poi.radius / scale + 34;
    for (let r = 0; r <= limit; r += 2) {
      const count = Math.max(1, Math.ceil(r * 2.5));
      for (let j = 0; j < count; j++) {
        const a = phase + j / count * Math.PI * 2;
        const x = poi.center.x + Math.cos(a) * r * scale, z = poi.center.z + Math.sin(a) * r * scale;
        candidates.push({ x, z, score: Math.hypot(x - target.x, z - target.z) / scale + r * .08 });
      }
    }
    candidates.sort((a, b) => a.score - b.score);
    let found: Vec3 | undefined;
    for (const point of candidates) {
      if (reserved.some(p => Math.hypot(p.x - point.x, p.z - point.z) < p.radius + radius + (station ? 1.1 : 2) * scale)) continue;
      const y = winterlightGround(island, point, radius);
      if (y !== undefined) { found = { x: point.x, y, z: point.z }; break; }
    }
    if (!found) throw new Error('No safe Winterlight site for ' + definition.id);
    const yaw = Math.atan2(poi.center.x - found.x, poi.center.z - found.z);
    reserved.push({ ...found, radius });
    if (station) result.stations.push({ ...definition as WinterlightStation, position: found, yaw, radius });
    else result.items.push({ ...definition as WinterlightItem, position: found, yaw });
  }
  // Public order matches the quest catalogue, not the safety planner's priority.
  result.stations.sort((a, b) => WINTERLIGHT_STATIONS.findIndex(s => s.id === a.id) - WINTERLIGHT_STATIONS.findIndex(s => s.id === b.id));
  return result;
}
