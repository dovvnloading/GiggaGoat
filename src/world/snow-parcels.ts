import { PARCELS, type Parcel } from '../gameplay/snow-pals';
import { gigBoardPosition } from './gig-board-sites';
import type { IslandData, Vec2, Vec3 } from './types';
import { winterlightGround, type WinterlightLayout } from './winterlight-layout';
import type { WonderLayout } from './wonder-layout';

export interface ParcelSite extends Parcel { position: Vec3; yaw: number }

/** Search outwards from a different pocket of each neighbourhood. Hold opened
 * sites in the layout too, so their neighbours never move as the save fills. */
export function placeSnowParcels(island: IslandData, festival: WinterlightLayout,
  wonders: WonderLayout, excluded: readonly Vec2[] = []): ParcelSite[] {
  const s = island.size / 600;
  const reserved: { at: Vec2; radius: number }[] = [];
  const reserve = (at: Vec2, radius: number) => reserved.push({ at, radius });
  for (const p of excluded) reserve(p, 4 * s);
  for (const p of island.spawns) reserve(p.position, 4 * s);
  for (const p of island.relics) reserve(p.position, 3 * s);
  for (const p of island.townSites ?? []) reserve(p, 3.4 * s);
  for (const p of island.pois) reserve(gigBoardPosition(island, p), 5 * s);
  for (const p of festival.items) reserve(p.position, 5 * s);
  for (const p of festival.stations) reserve(p.position, p.radius + 5 * s);
  for (const p of wonders.sites) {
    reserve(p.position, p.radius + 2 * s);
    for (const gate of p.gates ?? []) reserve(gate.position, 5 * s);
  }
  const sites: ParcelSite[] = [];
  const cover = island.props.filter(p => p.size.y > 1.3 * s && p.size.y < 12 * s &&
    ['tree-pine','tree-oak','rock','fence','shed','silo','log','hay-bale','kiosk-candy'].includes(p.kind));
  for (const parcel of PARCELS) {
    const poi = island.pois.find(p => p.id === parcel.district);
    if (!poi) continue;
    const r = poi.radius * parcel.distance;
    const tx = poi.center.x + r * Math.sin(parcel.angle), tz = poi.center.z + r * Math.cos(parcel.angle);
    const allowed = (x: number, z: number, spacing: number) =>
      Math.abs(x) < island.size / 2 && Math.abs(z) < island.size / 2 &&
      !reserved.some(p => (x - p.at.x) ** 2 + (z - p.at.z) ** 2 < p.radius ** 2) &&
      !sites.some(p => Math.hypot(x - p.position.x, z - p.position.z) < spacing * s);
    const place = (x: number, z: number, spacing: number): boolean => {
      if (!allowed(x,z,spacing)) return false;
      const y = winterlightGround(island, { x, z }, 1.65 * s);
      if (y === undefined) return false;
      sites.push({ ...parcel, position: { x, y, z }, yaw: Math.atan2(poi.center.x - x, poi.center.z - z) });
      return true;
    };
    // Nestle the parcel just beyond a landmark, with space to run around it.
    // Near the coast and on bare mountain paths fall back to clear ground.
    const pockets = cover.flatMap(prop => {
      const p = prop.transform.position, a = Math.atan2(p.z - poi.center.z,p.x - poi.center.x);
      if (Math.hypot(p.x-tx,p.z-tz) > 19*s) return [];
      const offset = Math.hypot(prop.size.x,prop.size.z)/2 + 2.45*s;
      return [0, 1.02, -1.02].map(turn => {
        const x = p.x + Math.cos(a+turn)*offset, z = p.z + Math.sin(a+turn)*offset;
        return { x, z, score: Math.hypot(x-tx,z-tz) + Math.abs(turn)*3*s };
      });
    }).sort((a,b) => a.score-b.score);
    if (pockets.some(p => place(p.x,p.z,14))) continue;
    search: for (const spacing of [14, 8, 4]) {
      for (let ring = 0; ring <= Math.ceil(poi.radius / s + 25); ring++) {
        const steps = Math.max(1, ring * 6);
        for (let j = 0; j < steps; j++) {
          const a = parcel.angle + j * Math.PI * 2 / steps;
          const x = tx + Math.cos(a) * ring * 2 * s, z = tz + Math.sin(a) * ring * 2 * s;
          if (place(x,z,spacing)) break search;
        }
      }
    }
  }
  return sites;
}

/** The present is forgiving at hoof height even when a giant goat's horns pass
 * above it. Only the closest unwrapped target in the forward sweep can answer. */
export function parcelInReach(sites: readonly ParcelSite[], opened: (id: string) => boolean, feet: Vec3,
  facing: Vec2, size: number, reach: number, scale: number): ParcelSite | undefined {
  let hit: ParcelSite | undefined, nearest = Infinity;
  for (const site of sites) {
    const dx = site.position.x - feet.x, dz = site.position.z - feet.z;
    const along = dx * facing.x + dz * facing.z, lateral = Math.abs(dx * facing.z - dz * facing.x);
    if (along < 0 || along > reach + .85 * size + .55 * scale ||
        lateral > .61 * scale + .34 * size || Math.abs(site.position.y - feet.y) > .8 * scale + .5 * size) continue;
    const distance = dx * dx + dz * dz;
    if (distance < nearest && !opened(site.id)) { nearest = distance; hit = site; }
  }
  return hit;
}
